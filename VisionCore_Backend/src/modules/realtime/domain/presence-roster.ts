import type { PresenceEntry, RealtimeUser } from './protocol';

interface ConnectionPresence {
    user: RealtimeUser;
    view: string | null;
    editingAppointmentId: string | null;
    connectedAt: Date;
}

/**
 * Quién está conectado en una sala y qué está haciendo. Un usuario con varias
 * pestañas aparece una sola vez (se agregan sus conexiones).
 */
export class PresenceRoster {
    private readonly connections = new Map<string, ConnectionPresence>();

    join(connectionId: string, user: RealtimeUser, now: Date): void {
        this.connections.set(connectionId, { user, view: null, editingAppointmentId: null, connectedAt: now });
    }

    leave(connectionId: string): void {
        this.connections.delete(connectionId);
    }

    /** Devuelve true si algo cambió (para no difundir instantáneas repetidas). */
    update(connectionId: string, view: string | null, editingAppointmentId: string | null): boolean {
        const current = this.connections.get(connectionId);
        if (!current) return false;
        if (current.view === view && current.editingAppointmentId === editingAppointmentId) return false;
        this.connections.set(connectionId, { ...current, view, editingAppointmentId });
        return true;
    }

    get size(): number {
        return this.connections.size;
    }

    snapshot(): PresenceEntry[] {
        const byUser = new Map<string, PresenceEntry>();
        for (const c of this.connections.values()) {
            const entry = byUser.get(c.user.userId) ?? {
                userId: c.user.userId, name: c.user.name, role: c.user.role,
                connections: 0, views: [], editingAppointmentIds: [], since: c.connectedAt.toISOString(),
            };
            entry.connections++;
            if (c.view && !entry.views.includes(c.view)) entry.views.push(c.view);
            if (c.editingAppointmentId && !entry.editingAppointmentIds.includes(c.editingAppointmentId)) {
                entry.editingAppointmentIds.push(c.editingAppointmentId);
            }
            if (c.connectedAt.toISOString() < entry.since) entry.since = c.connectedAt.toISOString();
            byUser.set(c.user.userId, entry);
        }
        return [...byUser.values()].sort((a, b) => a.name.localeCompare(b.name, 'es'));
    }
}
