import { io as connect, type Socket } from 'socket.io-client';

export interface TestSocket {
    socket: Socket;
    inbox: Array<{ event: string; payload: unknown }>;
    /** Espera el primer evento que cumpla `match` (incluye los que ya llegaron). */
    next: <T = unknown>(event: string, match?: (payload: T) => boolean, ms?: number) => Promise<T>;
    /** Resuelve con el error del handshake (connect_error) o falla si conecta. */
    rejected: () => Promise<Error & { data?: { code?: string } }>;
    disconnected: () => Promise<string>;
}

/**
 * Cliente Socket.IO de prueba: junta todo lo que llega y permite esperar un
 * evento concreto. Sin reconexión, para que las pruebas sean deterministas.
 */
export function testSocket(url: string, opts: { token?: string | null; origin?: string; onAck?: Record<string, boolean> } = {}): TestSocket {
    const socket = connect(url, {
        path: '/socket.io',
        transports: ['websocket'],
        reconnection: false,
        forceNew: true,
        auth: opts.token ? { token: opts.token } : {},
        ...(opts.origin && { extraHeaders: { Origin: opts.origin } }),
    });
    const inbox: Array<{ event: string; payload: unknown }> = [];
    const waiters: Array<{ event: string; match: (p: unknown) => boolean; resolve: (p: unknown) => void }> = [];

    socket.onAny((event: string, payload: unknown, ...rest: unknown[]) => {
        // Si el servidor pide confirmación (ack) y la prueba lo permite, se confirma.
        const ack = rest[rest.length - 1];
        if (typeof ack === 'function' && opts.onAck?.[event] !== false) (ack as () => void)();
        inbox.push({ event, payload });
        for (const w of [...waiters]) {
            if (w.event === event && w.match(payload)) {
                waiters.splice(waiters.indexOf(w), 1);
                w.resolve(payload);
            }
        }
    });

    const next = <T>(event: string, match: (p: T) => boolean = () => true, ms = 2_000) => new Promise<T>((resolve, reject) => {
        const found = inbox.find(m => m.event === event && match(m.payload as T));
        if (found) return resolve(found.payload as T);
        const timer = setTimeout(() => reject(new Error(`timeout esperando "${event}"`)), ms);
        waiters.push({ event, match: p => match(p as T), resolve: p => { clearTimeout(timer); resolve(p as T); } });
    });

    const rejected = () => new Promise<Error & { data?: { code?: string } }>((resolve, reject) => {
        socket.once('connect_error', err => resolve(err as Error & { data?: { code?: string } }));
        socket.once('connect', () => reject(new Error('se conectó y debía rechazarse')));
    });

    const disconnected = () => new Promise<string>(resolve => socket.once('disconnect', reason => resolve(reason)));

    return { socket, inbox, next, rejected, disconnected };
}
