import type { Clock } from '../../../shared/application/ports/clock';
import type { IdGenerator } from '../../../shared/application/ports/id-generator';
import { canSend, canSubscribe } from '../domain/channel-policy';
import { PresenceRoster } from '../domain/presence-roster';
import {
    CHANNELS, CloseCodes, PROTOCOL_VERSION,
    type Channel, type ClientMessage, type RealtimeUser, type ServerMessage,
} from '../domain/protocol';
import type {
    IntercomAppointmentLookup, RealtimeTransport, RealtimeUserDirectory, RoomResolver, SessionVerifier,
} from './ports';

interface Connection {
    id: string;
    room: string;
    user: RealtimeUser;
    channels: Set<Channel>;
}

export interface RealtimeHubDeps {
    transport: RealtimeTransport;
    verifier: SessionVerifier;
    users: RealtimeUserDirectory;
    rooms: RoomResolver;
    appointments: IntercomAppointmentLookup;
    clock: Clock;
    ids: IdGenerator;
}

export type AuthResult =
    | { ok: true; user: RealtimeUser; room: string; expiresAt?: Date | undefined }
    | { ok: false };

const INTERCOM_STATUSES = new Set(['SCHEDULED', 'CONFIRMED']);

/**
 * Orquestador del tiempo real (capa de aplicación). No sabe que existe un
 * WebSocket: recibe mensajes ya validados y responde a través del puerto
 * `RealtimeTransport`. Por eso se prueba sin red y se podría servir por otro
 * transporte (SSE, socket.io…) sin tocarlo.
 */
export class RealtimeHub {
    private readonly connections = new Map<string, Connection>();
    private readonly rosters = new Map<string, PresenceRoster>();

    constructor(private readonly deps: RealtimeHubDeps) {}

    // ── Ciclo de vida de la conexión ─────────────────────────────────────────

    /** Valida el token y que la cuenta siga activa. No registra la conexión. */
    async authenticate(token: string): Promise<AuthResult> {
        const claims = this.deps.verifier.verify(token);
        if (!claims) return { ok: false };
        const account = await this.deps.users.find(claims.userId);
        if (!account || !account.active) return { ok: false };
        return {
            ok: true,
            user: { userId: claims.userId, name: account.name, role: account.role },
            room: this.deps.rooms.roomForSession(claims),
            expiresAt: claims.expiresAt,
        };
    }

    connect(connectionId: string, user: RealtimeUser, room: string): void {
        this.connections.set(connectionId, { id: connectionId, room, user, channels: new Set() });
        this.roster(room).join(connectionId, user, this.deps.clock.now());
        this.deps.transport.send(connectionId, {
            type: 'welcome', protocol: PROTOCOL_VERSION, connectionId, user, channels: CHANNELS,
            serverTime: this.deps.clock.now().toISOString(),
        });
        this.broadcastPresence(room);
    }

    disconnect(connectionId: string): void {
        const conn = this.connections.get(connectionId);
        if (!conn) return;
        this.connections.delete(connectionId);
        this.roster(conn.room).leave(connectionId);
        this.broadcastPresence(conn.room);
    }

    isConnected(connectionId: string): boolean {
        return this.connections.has(connectionId);
    }

    // ── Mensajes del cliente ─────────────────────────────────────────────────

    async handle(connectionId: string, message: ClientMessage): Promise<void> {
        const conn = this.connections.get(connectionId);
        if (!conn) {
            this.deps.transport.close(connectionId, CloseCodes.UNAUTHORIZED, 'Primero envía el mensaje auth');
            return;
        }
        if (!canSend(conn.user.role, message.type)) {
            this.reply(conn, message, 'FORBIDDEN', 'Tu rol no puede enviar este mensaje');
            return;
        }

        switch (message.type) {
            case 'auth':
                this.send(conn, { type: 'error', code: 'ALREADY_AUTHENTICATED', message: 'La conexión ya está autenticada' });
                return;
            case 'ping':
                this.send(conn, { type: 'pong', id: message.id, sentAt: message.sentAt, serverTime: this.deps.clock.now().toISOString() });
                return;
            case 'subscribe':
                return this.subscribe(conn, message.channels);
            case 'unsubscribe':
                for (const c of message.channels) conn.channels.delete(c);
                this.send(conn, { type: 'subscribed', channels: [...conn.channels] });
                return;
            case 'presence.update':
                if (this.roster(conn.room).update(conn.id, message.view, message.editingAppointmentId)) {
                    this.broadcastPresence(conn.room);
                }
                return;
            case 'intercom.arrival':
            case 'intercom.call':
                return this.intercom(conn, message);
        }
    }

    // ── Difusión ─────────────────────────────────────────────────────────────

    /** Envía a todas las conexiones de la sala suscritas al canal. */
    publish(room: string, channel: Channel, message: ServerMessage): number {
        let delivered = 0;
        for (const conn of this.connections.values()) {
            if (conn.room === room && conn.channels.has(channel)) {
                this.deps.transport.send(conn.id, message);
                delivered++;
            }
        }
        return delivered;
    }

    stats(): { connections: number; rooms: number } {
        return { connections: this.connections.size, rooms: new Set([...this.connections.values()].map(c => c.room)).size };
    }

    // ── Internos ─────────────────────────────────────────────────────────────

    private subscribe(conn: Connection, channels: Channel[]): void {
        const denied = channels.filter(c => !canSubscribe(conn.user.role, c));
        for (const c of channels) if (!denied.includes(c)) conn.channels.add(c);
        this.send(conn, { type: 'subscribed', channels: [...conn.channels] });
        if (denied.length > 0) {
            this.send(conn, { type: 'error', code: 'CHANNEL_FORBIDDEN', message: `Sin permiso para: ${denied.join(', ')}` });
        }
        // Quien se suscribe a presencia recibe de inmediato el estado actual.
        if (channels.includes('presence') && conn.channels.has('presence')) {
            this.send(conn, { type: 'presence', users: this.roster(conn.room).snapshot() });
        }
    }

    private async intercom(conn: Connection, message: Extract<ClientMessage, { type: 'intercom.arrival' | 'intercom.call' }>): Promise<void> {
        const appointment = await this.deps.appointments.find(message.appointmentId, conn.room);
        if (!appointment) {
            this.reply(conn, message, 'APPOINTMENT_NOT_FOUND', 'La cita no existe');
            return;
        }
        if (!INTERCOM_STATUSES.has(appointment.status)) {
            this.reply(conn, message, 'APPOINTMENT_NOT_ACTIVE', 'Solo se avisa de citas agendadas o confirmadas');
            return;
        }
        const { status: _status, ...summary } = appointment;
        const delivered = this.publish(conn.room, 'intercom', {
            type: 'intercom',
            kind: message.type === 'intercom.arrival' ? 'arrival' : 'call',
            id: this.deps.ids.next(),
            from: conn.user,
            appointment: summary,
            at: this.deps.clock.now().toISOString(),
        });
        this.send(conn, { type: 'ack', id: message.id, ok: true, data: { delivered } });
    }

    private reply(conn: Connection, message: ClientMessage, code: string, text: string): void {
        if ('id' in message && typeof message.id === 'string' && message.type !== 'ping') {
            this.send(conn, { type: 'ack', id: message.id, ok: false, error: { code, message: text } });
        } else {
            this.send(conn, { type: 'error', code, message: text });
        }
    }

    private send(conn: Connection, message: ServerMessage): void {
        this.deps.transport.send(conn.id, message);
    }

    private roster(room: string): PresenceRoster {
        let roster = this.rosters.get(room);
        if (!roster) {
            roster = new PresenceRoster();
            this.rosters.set(room, roster);
        }
        return roster;
    }

    private broadcastPresence(room: string): void {
        const roster = this.roster(room);
        this.publish(room, 'presence', { type: 'presence', users: roster.snapshot() });
        if (roster.size === 0) this.rosters.delete(room);
    }
}
