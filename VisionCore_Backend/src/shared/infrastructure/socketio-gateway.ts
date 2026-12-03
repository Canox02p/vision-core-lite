import { randomUUID } from 'node:crypto';
import type { Server as HttpServer } from 'node:http';
import { Server, type Socket } from 'socket.io';
import type { ZodType } from 'zod';
import type { SocketAuthResult, SocketHub } from '../application/ports/socket-hub';

/** Códigos que viajan en `connect_error.data.code` o en los eventos `error`. */
export const SocketErrorCodes = {
    SESSION_INVALID: 'SESSION_INVALID',
    SESSION_EXPIRED: 'SESSION_EXPIRED',
    BAD_MESSAGE: 'BAD_MESSAGE',
    TOO_MANY_MESSAGES: 'TOO_MANY_MESSAGES',
    INTERNAL_ERROR: 'INTERNAL_ERROR',
} as const;

const LOCAL_ORIGIN = /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/;

/**
 * Sin Origin = cliente que no es navegador (CLI, pruebas): no hay cookies que
 * robar y de todos modos tiene que presentar un token válido.
 */
export const isOriginAllowed = (allowed: readonly string[], origin: string | undefined): boolean =>
    !origin || allowed.includes(origin) || LOCAL_ORIGIN.test(origin);

/**
 * Un solo servidor Socket.IO en el MISMO puerto que la API REST. Cada
 * protocolo (tiempo real del personal, chat con clientes) vive en su propio
 * namespace y nunca ve las conexiones del otro.
 */
export function createSocketServer(http: HttpServer, allowedOrigins: readonly string[], logger: Pick<Console, 'warn'> = console): Server {
    return new Server(http, {
        path: '/socket.io',
        serveClient: false,
        maxHttpBufferSize: 16 * 1024,
        // Latido propio de Socket.IO: detecta conexiones muertas y reconecta.
        pingInterval: 25_000,
        pingTimeout: 20_000,
        cors: { origin: (origin, cb) => cb(null, isOriginAllowed(allowedOrigins, origin)) },
        // CORS no aplica al upgrade a WebSocket: aquí se frena el Cross-Site WebSocket Hijacking.
        allowRequest: (req, cb) => {
            const ok = isOriginAllowed(allowedOrigins, req.headers.origin);
            if (!ok) logger.warn(`[socket.io] origen rechazado: ${req.headers.origin}`);
            cb(ok ? null : 'Origen no permitido', ok);
        },
    });
}

export interface SocketGatewayOptions<M> {
    /** Namespace de Socket.IO, p. ej. "/chat". */
    namespace: string;
    /** Valida TODO lo que llega antes de que toque la aplicación. */
    schema: ZodType<M>;
    /** Límite de mensajes por conexión en una ventana de 10 s. */
    maxMessagesPer10s?: number;
    /** Cuánto se espera la confirmación de entrega del cliente. */
    deliveryTimeoutMs?: number;
    logger?: Pick<Console, 'info' | 'warn'>;
}

type Reply = (response: unknown) => void;
type AuthOk<U> = Extract<SocketAuthResult<U>, { ok: true }>;

const authError = (message: string, code: string) => Object.assign(new Error(message), { data: { code } });

/**
 * Adaptador Socket.IO genérico. Traduce eventos ↔ mensajes del protocolo:
 * el NOMBRE del evento es el `type` del mensaje, así los hubs (capa de
 * aplicación) no saben qué transporte hay debajo.
 *
 *  - Autenticación en el handshake (`auth: { token }`), antes de conectar.
 *  - Comandos con confirmación: si el cliente manda un callback (ack de
 *    Socket.IO), la respuesta `ack` del hub se entrega por ese callback.
 *  - Entrega confirmada: `send(…, onDelivered)` espera el ack del destinatario.
 *  - Límite de mensajes por conexión y cierre al vencer la sesión.
 *
 * M = mensajes del cliente · U = sesión autenticada · S = mensajes del servidor
 */
export class SocketIoGateway<M extends { type: string }, U, S extends { type: string }> {
    private readonly sockets = new Map<string, Socket>();
    /** Callbacks de comandos que esperan respuesta, por `${conexión}:${id}`. */
    private readonly replies = new Map<string, Reply>();
    private hub: SocketHub<M, U> | null = null;
    private readonly opts: Required<Omit<SocketGatewayOptions<M>, 'logger'>> & { logger: Pick<Console, 'info' | 'warn'> };

    constructor(options: SocketGatewayOptions<M>) {
        this.opts = { maxMessagesPer10s: 60, deliveryTimeoutMs: 10_000, logger: console, ...options };
    }

    bindHub(hub: SocketHub<M, U>): void {
        this.hub = hub;
    }

    /** Registra el namespace en el servidor Socket.IO compartido. */
    attach(io: Server): () => Promise<void> {
        const nsp = io.of(this.opts.namespace);
        nsp.use((socket, next) => { void this.authenticate(socket, next); });
        nsp.on('connection', socket => this.onConnection(socket));
        return async () => {
            for (const socket of this.sockets.values()) socket.disconnect(true);
            nsp.removeAllListeners();
        };
    }

    // ── Transporte (lo usa el hub) ───────────────────────────────────────────

    /** Envía un mensaje; con `onDelivered`, avisa cuando el destinatario confirma que lo recibió. */
    send(connectionId: string, message: S, onDelivered?: () => void): void {
        const socket = this.sockets.get(connectionId);
        if (!socket) return;
        const id = (message as { id?: unknown }).id;
        if (message.type === 'ack' && typeof id === 'string') {
            const key = `${connectionId}:${id}`;
            const reply = this.replies.get(key);
            if (reply) {
                this.replies.delete(key);
                reply(message);
                return;
            }
        }
        if (onDelivered) {
            socket.timeout(this.opts.deliveryTimeoutMs).emit(message.type, message, (err: Error | null) => {
                if (!err) onDelivered();
            });
        } else {
            socket.emit(message.type, message);
        }
    }

    close(connectionId: string, _code: number, reason: string): void {
        const socket = this.sockets.get(connectionId);
        if (!socket) return;
        socket.emit('error', { type: 'error', code: SocketErrorCodes.SESSION_INVALID, message: reason });
        socket.disconnect(true);
    }

    // ── Internos ─────────────────────────────────────────────────────────────

    private async authenticate(socket: Socket, next: (err?: Error) => void): Promise<void> {
        const token = (socket.handshake.auth as { token?: unknown } | undefined)?.token;
        if (!this.hub) return next(authError('El servidor aún no está listo', SocketErrorCodes.INTERNAL_ERROR));
        if (typeof token !== 'string' || token.length === 0 || token.length > 4096) {
            return next(authError('Falta el token de sesión', SocketErrorCodes.SESSION_INVALID));
        }
        try {
            const auth = await this.hub.authenticate(token);
            if (!auth.ok) return next(authError('Tu sesión no es válida o expiró', SocketErrorCodes.SESSION_INVALID));
            socket.data.auth = auth;
            next();
        } catch (err) {
            this.opts.logger.warn(`[socket.io ${this.opts.namespace}] no se pudo validar la sesión: ${(err as Error).message}`);
            next(authError('No se pudo validar la sesión', SocketErrorCodes.INTERNAL_ERROR));
        }
    }

    private onConnection(socket: Socket): void {
        const hub = this.hub;
        const auth = socket.data.auth as AuthOk<U> | undefined;
        if (!hub || !auth) {
            socket.disconnect(true);
            return;
        }
        const id = socket.id;
        this.sockets.set(id, socket);

        let expiry: NodeJS.Timeout | null = null;
        if (auth.expiresAt) {
            const ms = Math.max(0, Math.min(auth.expiresAt.getTime() - Date.now(), 2_147_483_647));
            expiry = setTimeout(() => {
                this.emitError(socket, SocketErrorCodes.SESSION_EXPIRED, 'Tu sesión venció');
                socket.disconnect(true);
            }, ms);
        }

        let windowStart = Date.now();
        let count = 0;
        const rateLimited = () => {
            const now = Date.now();
            if (now - windowStart > 10_000) { windowStart = now; count = 0; }
            return ++count > this.opts.maxMessagesPer10s;
        };

        socket.onAny((event: string, ...args: unknown[]) => {
            if (rateLimited()) {
                this.emitError(socket, SocketErrorCodes.TOO_MANY_MESSAGES, 'Demasiados mensajes');
                socket.disconnect(true);
                return;
            }
            void this.onEvent(socket, hub, event, args);
        });
        socket.on('disconnect', () => {
            if (expiry) clearTimeout(expiry);
            this.sockets.delete(id);
            for (const key of [...this.replies.keys()]) if (key.startsWith(`${id}:`)) this.replies.delete(key);
            hub.disconnect(id);
        });

        hub.connect(id, auth.user, auth.room);
    }

    private async onEvent(socket: Socket, hub: SocketHub<M, U>, event: string, args: unknown[]): Promise<void> {
        const reply = typeof args[args.length - 1] === 'function' ? (args.pop() as Reply) : undefined;
        const payload = args[0] ?? {};
        const fail = (code: string, message: string) => (reply
            ? reply({ type: 'ack', id: '', ok: false, error: { code, message } })
            : this.emitError(socket, code, message));

        if (typeof payload !== 'object' || payload === null || Array.isArray(payload)) {
            return fail(SocketErrorCodes.BAD_MESSAGE, 'El mensaje debe ser un objeto JSON');
        }
        const candidate: Record<string, unknown> = { ...(payload as Record<string, unknown>), type: event };

        // Comando con confirmación: el id de correlación lo pone el gateway si no viene.
        let replyKey: string | null = null;
        if (reply) {
            if (typeof candidate.id !== 'string') candidate.id = randomUUID();
            replyKey = `${socket.id}:${candidate.id as string}`;
            this.replies.set(replyKey, reply);
        }

        const parsed = this.opts.schema.safeParse(candidate);
        if (!parsed.success) {
            if (replyKey) this.replies.delete(replyKey);
            return fail(SocketErrorCodes.BAD_MESSAGE, parsed.error.issues[0]?.message ?? 'Mensaje inválido');
        }

        try {
            await hub.handle(socket.id, parsed.data);
        } catch (err) {
            this.opts.logger.warn(`[socket.io ${this.opts.namespace}] fallo al atender ${event}: ${(err as Error).message}`);
            if (replyKey) this.replies.delete(replyKey);
            return fail(SocketErrorCodes.INTERNAL_ERROR, 'No se pudo procesar el mensaje');
        }

        // El hub no respondió nada propio: se confirma que se recibió y procesó.
        if (replyKey) {
            const pending = this.replies.get(replyKey);
            if (pending) {
                this.replies.delete(replyKey);
                pending({ type: 'ack', id: candidate.id, ok: true });
            }
        }
    }

    private emitError(socket: Socket, code: string, message: string): void {
        socket.emit('error', { type: 'error', code, message });
    }
}
