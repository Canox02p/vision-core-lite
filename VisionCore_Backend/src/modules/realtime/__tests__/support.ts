import type { Role } from '../../../shared/domain/role';
import type { ServerMessage } from '../domain/protocol';
import type { IntercomAppointmentLookup, RealtimeTransport, RealtimeUserDirectory, RoomResolver, SessionVerifier } from '../application/ports';
import { RealtimeHub } from '../application/realtime-hub';

export const USERS: Record<string, { name: string; role: Role; active: boolean }> = {
    recep: { name: 'Carla Recepción', role: 'RECEPTIONIST', active: true },
    opto: { name: 'Dr. Iván', role: 'OPTOMETRIST', active: true },
    admin: { name: 'Laura Admin', role: 'ADMIN', active: true },
    off: { name: 'Inactivo', role: 'ADMIN', active: false },
    other: { name: 'Otra clínica', role: 'ADMIN', active: true },
};

export const APPT = '11111111-1111-4111-8111-111111111111';
export const APPT_CANCELLED = '22222222-2222-4222-8222-222222222222';

export class FakeTransport implements RealtimeTransport {
    readonly sent: Array<{ to: string; message: ServerMessage }> = [];
    readonly closed: Array<{ id: string; code: number }> = [];
    send(to: string, message: ServerMessage) { this.sent.push({ to, message }); }
    close(id: string, code: number) { this.closed.push({ id, code }); }
    to(id: string, type?: ServerMessage['type']) { return this.sent.filter(s => s.to === id && (!type || s.message.type === type)).map(s => s.message); }
    clear() { this.sent.length = 0; }
}

/** El token es el id del usuario ("token:<id>"). */
export const verifier: SessionVerifier = {
    verify: token => {
        const id = token.startsWith('token:') ? token.slice(6) : null;
        const u = id ? USERS[id] : undefined;
        return id && u ? { userId: id, role: u.role, ...(id === 'other' && { scope: 'b' }) } : null;
    },
};

export const users: RealtimeUserDirectory = { find: async id => USERS[id] ?? null };

/** La sesión con scope "b" vive en otra sala: sirve para probar el aislamiento. */
export const rooms: RoomResolver = {
    roomForSession: s => (s.scope === 'b' ? 'clinic-b' : 'clinic-a'),
    roomForEvent: () => 'clinic-a',
};

export const appointments: IntercomAppointmentLookup = {
    find: async id => {
        if (id === APPT) return { id, startsAt: '2026-12-02T16:00:00.000Z', status: 'CONFIRMED', patient: { id: 'p1', name: 'Mariana Solís' }, practitioner: { id: 'opto', name: 'Dr. Iván' } };
        if (id === APPT_CANCELLED) return { id, startsAt: '2026-12-02T16:00:00.000Z', status: 'CANCELLED', patient: { id: 'p2', name: 'Joaquín' }, practitioner: null };
        return null;
    },
};

export const buildHub = (transport: RealtimeTransport = new FakeTransport()) => {
    let n = 0;
    const hub = new RealtimeHub({
        transport, verifier, users, rooms, appointments,
        clock: { now: () => new Date('2026-12-01T15:00:00.000Z') },
        ids: { next: () => `msg-${++n}` },
    });
    return hub;
};

/** Conecta (auth + connect) a un usuario de prueba con el id de conexión dado. */
export const join = async (hub: RealtimeHub, connectionId: string, userId: string) => {
    const auth = await hub.authenticate(`token:${userId}`);
    if (!auth.ok) throw new Error('auth falló');
    hub.connect(connectionId, auth.user, auth.room);
};
