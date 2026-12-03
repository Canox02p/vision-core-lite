import { io, type Socket } from 'socket.io-client';
import { SOCKET_PATH, isSessionError, resolveSocketUrl } from '@/modules/shared/infrastructure/socket-url';
import type { ChatClientMessage, ChatServerMessage } from '../domain/protocol';

export type ChatSocketStatus = 'idle' | 'connecting' | 'online' | 'reconnecting' | 'offline';

export interface ChatSocketOptions {
  /** URL del namespace, p. ej. http://localhost:4000/chat. */
  url: string;
  getToken: () => string | null;
  /** El servidor rechazó la sesión (token vencido, conversación borrada…). */
  onUnauthorized?: () => void;
}

type Listener<T> = (value: T) => void;

/**
 * Cliente del chat en tiempo real (Socket.IO, namespace `/chat`), sin React:
 *  - el token viaja en el handshake,
 *  - Socket.IO reconecta solo (espera exponencial + aleatoria) y detecta
 *    conexiones muertas con su latido,
 *  - confirma con ack cada `chat.message` que recibe: así el servidor marca
 *    el mensaje como "entregado" (✓✓) en cuanto llega a este dispositivo.
 * Los mensajes se envían por REST; por aquí van "escribiendo", palomitas,
 * presencia y todo lo que llega al instante.
 */
export class ChatSocket {
  private socket: Socket | null = null;
  private status: ChatSocketStatus = 'idle';
  private unauthorized = false;
  private retryTimer: ReturnType<typeof setTimeout> | null = null;
  private readonly messageListeners = new Set<Listener<ChatServerMessage>>();
  private readonly statusListeners = new Set<Listener<ChatSocketStatus>>();

  constructor(private readonly opts: ChatSocketOptions) {}

  start(): void {
    if (this.socket) return;
    if (!this.opts.getToken()) { this.setStatus('offline'); return; }
    this.unauthorized = false;
    this.setStatus('connecting');
    const socket = io(this.opts.url, {
      path: SOCKET_PATH,
      transports: ['websocket', 'polling'],
      auth: cb => cb({ token: this.opts.getToken() ?? '' }),
      reconnectionDelay: 1_000,
      reconnectionDelayMax: 30_000,
      randomizationFactor: 0.5,
    });
    this.socket = socket;

    socket.on('connect_error', err => {
      if (!socket.active) {
        if (isSessionError((err as Error & { data?: { code?: string } }).data?.code)) return this.fail();
        this.setStatus('reconnecting');
        this.retryTimer = setTimeout(() => socket.connect(), 5_000);
        return;
      }
      this.setStatus('reconnecting');
    });
    socket.on('disconnect', reason => {
      if (reason === 'io client disconnect') return;
      if (this.unauthorized) return this.fail();
      this.setStatus('reconnecting');
      if (!socket.active) this.retryTimer = setTimeout(() => socket.connect(), 3_000);
    });
    socket.onAny((_event: string, message: ChatServerMessage, ...rest: unknown[]) => {
      this.receive(message);
      // Ack: "ya lo tengo en pantalla" → el servidor lo marca como entregado.
      const ack = rest[rest.length - 1];
      if (typeof ack === 'function') (ack as () => void)();
    });
  }

  stop(): void {
    if (this.retryTimer) clearTimeout(this.retryTimer);
    this.retryTimer = null;
    this.socket?.removeAllListeners();
    this.socket?.offAny();
    this.socket?.disconnect();
    this.socket = null;
    this.setStatus('idle');
  }

  reconnectNow(): void {
    if (!this.socket || this.socket.connected) return;
    if (this.retryTimer) clearTimeout(this.retryTimer);
    this.socket.connect();
  }

  getStatus(): ChatSocketStatus {
    return this.status;
  }

  onMessage(l: Listener<ChatServerMessage>) { this.messageListeners.add(l); return () => { this.messageListeners.delete(l); }; }
  onStatus(l: Listener<ChatSocketStatus>) { this.statusListeners.add(l); return () => { this.statusListeners.delete(l); }; }

  /** Envía si hay conexión; si no, se descarta (lo efímero no se encola). Cada mensaje es un evento con su `type`. */
  send(message: ChatClientMessage): boolean {
    if (this.status !== 'online' || !this.socket?.connected) return false;
    const { type, ...payload } = message;
    this.socket.emit(type, payload);
    return true;
  }

  private receive(message: ChatServerMessage): void {
    if (!message || typeof message !== 'object') return;
    if (message.type === 'welcome') this.setStatus('online');
    else if (message.type === 'error' && isSessionError(message.code)) this.unauthorized = true;
    for (const l of this.messageListeners) l(message);
  }

  private fail(): void {
    this.socket?.removeAllListeners();
    this.socket?.offAny();
    this.socket?.disconnect();
    this.socket = null;
    this.setStatus('offline');
    this.opts.onUnauthorized?.();
  }

  private setStatus(status: ChatSocketStatus): void {
    if (this.status === status) return;
    this.status = status;
    for (const l of this.statusListeners) l(status);
  }
}

/** http://host:4000/chat a partir de la URL de la API (o VITE_SOCKET_URL). */
export const resolveChatSocketUrl = (apiUrl: string): string => resolveSocketUrl(apiUrl, '/chat');
