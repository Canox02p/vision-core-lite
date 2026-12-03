import { io, type Socket } from 'socket.io-client';
import { SOCKET_PATH, isSessionError, resolveSocketUrl } from '@/modules/shared/infrastructure/socket-url';
import type { AckMessage, Channel, ClientMessage, RealtimeUser, ServerMessage } from '../domain/protocol';

export type ConnectionStatus = 'idle' | 'connecting' | 'online' | 'reconnecting' | 'offline';

export interface TrafficEntry {
  seq: number;
  at: number;
  direction: 'in' | 'out';
  message: ServerMessage | ClientMessage;
}

export interface RealtimeClientOptions {
  /** URL del namespace, p. ej. http://localhost:4000/realtime. */
  url: string;
  getToken: () => string | null;
  channels: Channel[];
  /** La sesión fue rechazada (token vencido o cuenta desactivada). */
  onUnauthorized?: () => void;
  /** Cada cuánto se mide la latencia (ping → pong de la aplicación). */
  heartbeatMs?: number;
  ackTimeoutMs?: number;
}

type Listener<T> = (value: T) => void;

/**
 * Cliente de tiempo real (Socket.IO, namespace `/realtime`), sin React:
 *  - el token viaja en el handshake (y se vuelve a leer en cada reconexión),
 *  - Socket.IO reconecta solo con espera exponencial + aleatoria y detecta
 *    conexiones muertas con su propio latido,
 *  - los comandos con respuesta usan el ack nativo (`emitWithAck`),
 *  - tras cada reconexión se vuelve a suscribir y a reportar la presencia.
 * Cada mensaje del protocolo es un evento cuyo nombre es su `type`.
 */
export class RealtimeClient {
  private socket: Socket | null = null;
  private status: ConnectionStatus = 'idle';
  private seq = 0;
  private unauthorized = false;
  private presence: { view: string | null; editingAppointmentId: string | null } | null = null;
  private readonly pings = new Map<string, { resolve: (ms: number) => void; timer: ReturnType<typeof setTimeout> }>();
  private readonly messageListeners = new Set<Listener<ServerMessage>>();
  private readonly statusListeners = new Set<Listener<ConnectionStatus>>();
  private readonly trafficListeners = new Set<Listener<TrafficEntry>>();
  private heartbeatTimer: ReturnType<typeof setInterval> | null = null;
  private retryTimer: ReturnType<typeof setTimeout> | null = null;

  latencyMs: number | null = null;
  me: RealtimeUser | null = null;

  constructor(private readonly opts: RealtimeClientOptions) {}

  // ── Ciclo de vida ──────────────────────────────────────────────────────────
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
      // Rechazo del servidor en el handshake: Socket.IO ya no reintenta solo.
      if (!socket.active) {
        if (isSessionError((err as Error & { data?: { code?: string } }).data?.code)) return this.fail();
        this.setStatus('reconnecting');
        this.retryTimer = setTimeout(() => socket.connect(), 5_000);
        return;
      }
      this.setStatus('reconnecting');
    });
    socket.on('disconnect', reason => {
      this.stopHeartbeat();
      if (reason === 'io client disconnect') return;
      if (this.unauthorized) return this.fail();
      if (socket.active) { this.setStatus('reconnecting'); return; }
      // El servidor cerró la conexión (p. ej. límite de mensajes): reintento con calma.
      this.setStatus('reconnecting');
      this.retryTimer = setTimeout(() => socket.connect(), 3_000);
    });
    socket.onAny((_event: string, message: ServerMessage) => this.receive(message));
  }

  stop(): void {
    this.stopHeartbeat();
    if (this.retryTimer) clearTimeout(this.retryTimer);
    this.retryTimer = null;
    for (const [, p] of this.pings) clearTimeout(p.timer);
    this.pings.clear();
    this.socket?.removeAllListeners();
    this.socket?.offAny();
    this.socket?.disconnect();
    this.socket = null;
    this.setStatus('idle');
  }

  /** Reintenta ya (p. ej. cuando el navegador recupera la red). */
  reconnectNow(): void {
    if (!this.socket || this.socket.connected) return;
    if (this.retryTimer) clearTimeout(this.retryTimer);
    this.socket.connect();
  }

  getStatus(): ConnectionStatus {
    return this.status;
  }

  // ── Suscripciones a cambios ────────────────────────────────────────────────
  onMessage(l: Listener<ServerMessage>) { this.messageListeners.add(l); return () => { this.messageListeners.delete(l); }; }
  onStatus(l: Listener<ConnectionStatus>) { this.statusListeners.add(l); return () => { this.statusListeners.delete(l); }; }
  onTraffic(l: Listener<TrafficEntry>) { this.trafficListeners.add(l); return () => { this.trafficListeners.delete(l); }; }

  // ── Envío ──────────────────────────────────────────────────────────────────
  setPresence(view: string | null, editingAppointmentId: string | null): void {
    const same = this.presence?.view === view && this.presence?.editingAppointmentId === editingAppointmentId;
    this.presence = { view, editingAppointmentId };
    if (!same && this.status === 'online') this.raw({ type: 'presence.update', view, editingAppointmentId });
  }

  /** Comando con confirmación (ack nativo de Socket.IO). Nunca rechaza: devuelve el ack (ok o error). */
  async request(message: { type: 'intercom.arrival' | 'intercom.call'; appointmentId: string }): Promise<AckMessage> {
    const id = crypto.randomUUID();
    const socket = this.socket;
    if (!socket || this.status !== 'online') {
      return { type: 'ack', id, ok: false, error: { code: 'OFFLINE', message: 'Sin conexión en tiempo real' } };
    }
    this.emitTraffic('out', { ...message, id });
    try {
      const ack = await socket.timeout(this.opts.ackTimeoutMs ?? 8_000).emitWithAck(message.type, { id, appointmentId: message.appointmentId }) as AckMessage;
      this.emitTraffic('in', ack);
      return ack;
    } catch {
      return { type: 'ack', id, ok: false, error: { code: 'TIMEOUT', message: 'El servidor no respondió a tiempo' } };
    }
  }

  /** Ping manual: resuelve con la latencia ida y vuelta en ms. */
  ping(): Promise<number> {
    const id = crypto.randomUUID();
    return new Promise((resolve, reject) => {
      if (this.status !== 'online') return reject(new Error('Sin conexión'));
      const timer = setTimeout(() => { this.pings.delete(id); reject(new Error('Sin respuesta')); }, 5_000);
      this.pings.set(id, { resolve, timer });
      this.raw({ type: 'ping', id, sentAt: Date.now() });
    });
  }

  // ── Internos ───────────────────────────────────────────────────────────────
  private receive(message: ServerMessage): void {
    if (!message || typeof message !== 'object') return;
    this.emitTraffic('in', message);
    switch (message.type) {
      case 'welcome':
        this.me = message.user;
        this.setStatus('online');
        this.raw({ type: 'subscribe', channels: this.opts.channels });
        if (this.presence) this.raw({ type: 'presence.update', ...this.presence });
        this.startHeartbeat();
        break;
      case 'pong': {
        if (typeof message.sentAt === 'number') this.latencyMs = Date.now() - message.sentAt;
        const pending = message.id ? this.pings.get(message.id) : undefined;
        if (pending && message.id) { clearTimeout(pending.timer); this.pings.delete(message.id); pending.resolve(this.latencyMs ?? 0); }
        break;
      }
      case 'error':
        if (isSessionError(message.code)) this.unauthorized = true;
        break;
    }
    for (const l of this.messageListeners) l(message);
  }

  private fail(): void {
    this.stopHeartbeat();
    this.socket?.removeAllListeners();
    this.socket?.offAny();
    this.socket?.disconnect();
    this.socket = null;
    this.setStatus('offline');
    this.opts.onUnauthorized?.();
  }

  private startHeartbeat(): void {
    this.stopHeartbeat();
    const beat = () => { if (this.status === 'online') this.raw({ type: 'ping', sentAt: Date.now() }); };
    beat();
    this.heartbeatTimer = setInterval(beat, this.opts.heartbeatMs ?? 25_000);
  }

  private stopHeartbeat(): void {
    if (this.heartbeatTimer) clearInterval(this.heartbeatTimer);
    this.heartbeatTimer = null;
  }

  /** Cada mensaje del protocolo es un evento: el nombre es su `type`. */
  private raw(message: ClientMessage): void {
    if (!this.socket?.connected) return;
    const { type, ...payload } = message;
    this.socket.emit(type, payload);
    this.emitTraffic('out', message.type === 'auth' ? { ...message, token: '••••' } : message);
  }

  private setStatus(status: ConnectionStatus): void {
    if (this.status === status) return;
    this.status = status;
    for (const l of this.statusListeners) l(status);
  }

  private emitTraffic(direction: 'in' | 'out', message: ServerMessage | ClientMessage): void {
    const entry = { seq: ++this.seq, at: Date.now(), direction, message };
    for (const l of this.trafficListeners) l(entry);
  }
}

/** http://host:4000/realtime a partir de la URL de la API (o VITE_SOCKET_URL). */
export const resolveRealtimeUrl = (apiUrl: string): string => resolveSocketUrl(apiUrl, '/realtime');
