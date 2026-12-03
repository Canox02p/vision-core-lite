/**
 * Protocolo de tiempo real del personal (namespace `/realtime` de Socket.IO,
 * versión 1). Copia del contrato del backend:
 * `VisionCore_Backend/src/modules/realtime/domain/protocol.ts` — deben coincidir.
 * Cada mensaje viaja como un evento cuyo nombre es su `type`; el token va en el handshake.
 */
export const PROTOCOL_VERSION = 1;

export const CHANNELS = ['agenda', 'patients', 'consultations', 'settings', 'presence', 'intercom'] as const;
export type Channel = typeof CHANNELS[number];

export type RealtimeRole = 'ADMIN' | 'OPTOMETRIST' | 'RECEPTIONIST';

export interface RealtimeUser {
  userId: string;
  name: string;
  role: RealtimeRole;
}

export type ClientMessage =
  | { type: 'auth'; token: string }
  | { type: 'ping'; id?: string; sentAt?: number }
  | { type: 'subscribe'; channels: Channel[] }
  | { type: 'unsubscribe'; channels: Channel[] }
  | { type: 'presence.update'; view: string | null; editingAppointmentId: string | null }
  | { type: 'intercom.arrival'; id: string; appointmentId: string }
  | { type: 'intercom.call'; id: string; appointmentId: string };

export interface ActivityEvent {
  name: string;
  occurredAt: string;
  actor: { userId: string; name: string } | null;
  data: Record<string, unknown>;
}

export interface PresenceEntry {
  userId: string;
  name: string;
  role: RealtimeRole;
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

export type AckMessage =
  | { type: 'ack'; id: string; ok: true; data?: unknown }
  | { type: 'ack'; id: string; ok: false; error: { code: string; message: string } };

export type IntercomMessage = { type: 'intercom'; kind: 'arrival' | 'call'; id: string; from: RealtimeUser; appointment: IntercomAppointment; at: string };

export type ServerMessage =
  | { type: 'welcome'; protocol: number; connectionId: string; user: RealtimeUser; channels: Channel[]; serverTime: string }
  | { type: 'pong'; id?: string; sentAt?: number; serverTime: string }
  | { type: 'subscribed'; channels: Channel[] }
  | { type: 'event'; channel: Channel; event: ActivityEvent }
  | { type: 'presence'; users: PresenceEntry[] }
  | IntercomMessage
  | AckMessage
  | { type: 'error'; code: string; message: string };

/** Nombre legible de cada pantalla que reporta la presencia. */
export const VIEW_LABELS: Record<string, string> = {
  inicio: 'Inicio',
  pacientes: 'Pacientes',
  paciente: 'Expediente',
  agenda: 'Agenda',
  revisiones: 'Revisiones',
  mensajes: 'Mensajes',
  consultas: 'Consultas',
  configuracion: 'Configuración',
  'tiempo-real': 'Tiempo real',
};
