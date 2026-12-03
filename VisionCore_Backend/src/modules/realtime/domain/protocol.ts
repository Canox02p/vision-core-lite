import type { Role } from '../../../shared/domain/role';

/**
 * Protocolo de tiempo real del personal: namespace `/realtime` de Socket.IO
 * (JSON, versión 1). Es el contrato entre el servidor y el navegador: el
 * frontend tiene una copia en `VisionCore/src/modules/realtime/domain/protocol.ts`.
 *
 * Cada mensaje viaja como un EVENTO cuyo nombre es su `type`. El token va en el
 * handshake (`auth: { token }`). Los comandos con respuesta (intercomunicador)
 * usan el ack de Socket.IO: el `ack` del servidor llega por el callback.
 *
 *   Cliente → Servidor: ping · subscribe · unsubscribe · presence.update
 *                       · intercom.arrival · intercom.call
 *   Servidor → Cliente: welcome · pong · subscribed · event · presence
 *                       · intercom · ack · error
 */
export const PROTOCOL_VERSION = 1;

export const CHANNELS = ['agenda', 'patients', 'consultations', 'settings', 'presence', 'intercom'] as const;
export type Channel = typeof CHANNELS[number];

export interface RealtimeUser {
    userId: string;
    name: string;
    role: Role;
}

// ── Cliente → Servidor ────────────────────────────────────────────────────────
export type ClientMessage =
    | { type: 'auth'; token: string }
    | { type: 'ping'; id?: string | undefined; sentAt?: number | undefined }
    | { type: 'subscribe'; channels: Channel[] }
    | { type: 'unsubscribe'; channels: Channel[] }
    /** Qué pantalla mira el usuario y qué cita está editando (null = ninguna). */
    | { type: 'presence.update'; view: string | null; editingAppointmentId: string | null }
    /** Recepción avisa a consultorio que el paciente de la cita llegó. */
    | { type: 'intercom.arrival'; id: string; appointmentId: string }
    /** Consultorio pide que pase el paciente de la cita. */
    | { type: 'intercom.call'; id: string; appointmentId: string };

// ── Servidor → Cliente ────────────────────────────────────────────────────────
export interface ActivityEvent {
    /** Nombre del evento de dominio, p. ej. "appointment.scheduled". */
    name: string;
    occurredAt: string;
    actor: { userId: string; name: string } | null;
    data: Record<string, unknown>;
}

export interface PresenceEntry {
    userId: string;
    name: string;
    role: Role;
    /** Pestañas abiertas por este usuario. */
    connections: number;
    views: string[];
    editingAppointmentIds: string[];
    since: string;
}

export interface IntercomAppointment {
    id: string;
    startsAt: string;
    patient: { id: string; name: string };
    practitioner: { id: string; name: string } | null;
}

export type ServerMessage =
    | { type: 'welcome'; protocol: number; connectionId: string; user: RealtimeUser; channels: readonly Channel[]; serverTime: string }
    | { type: 'pong'; id?: string | undefined; sentAt?: number | undefined; serverTime: string }
    | { type: 'subscribed'; channels: Channel[] }
    | { type: 'event'; channel: Channel; event: ActivityEvent }
    | { type: 'presence'; users: PresenceEntry[] }
    | { type: 'intercom'; kind: 'arrival' | 'call'; id: string; from: RealtimeUser; appointment: IntercomAppointment; at: string }
    | { type: 'ack'; id: string; ok: true; data?: unknown }
    | { type: 'ack'; id: string; ok: false; error: { code: string; message: string } }
    | { type: 'error'; code: string; message: string };

/** Códigos de cierre propios (rango 4000-4999 reservado a aplicaciones). */
export const CloseCodes = {
    BAD_MESSAGE: 4400,
    UNAUTHORIZED: 4401,
    TOO_MANY_MESSAGES: 4429,
} as const;
