/**
 * Modelo de dominio de la agenda en el frontend. `Appointment` es exactamente
 * la `AppointmentView` que devuelve `GET /api/appointments` (fechas ISO UTC).
 */

export const APPOINTMENT_STATUSES = ['SCHEDULED', 'CONFIRMED', 'COMPLETED', 'CANCELLED', 'NO_SHOW'] as const;
export type AppointmentStatus = typeof APPOINTMENT_STATUSES[number];

/** Estados "vivos": ocupan agenda y todavía se pueden modificar. */
export const ACTIVE_STATUSES: readonly AppointmentStatus[] = ['SCHEDULED', 'CONFIRMED'];

export const isActiveStatus = (status: AppointmentStatus): boolean => ACTIVE_STATUSES.includes(status);

export const isAppointmentStatus = (value: unknown): value is AppointmentStatus =>
  typeof value === 'string' && (APPOINTMENT_STATUSES as readonly string[]).includes(value);

export interface AppointmentPatientRef {
  id: string;
  name: string;
  phone: string | null;
  email: string | null;
}

export interface AppointmentPractitionerRef {
  id: string;
  name: string;
}

export interface Appointment {
  id: string;
  status: AppointmentStatus;
  startsAt: string;
  endsAt: string;
  durationMinutes: number;
  reason: string | null;
  notes: string | null;
  cancelReason: string | null;
  cancelledAt: string | null;
  createdById: string | null;
  createdAt: string;
  updatedAt: string;
  patient: AppointmentPatientRef;
  practitioner: AppointmentPractitionerRef | null;
}

/** Profesional que puede atender citas (optometrista o admin activo). */
export interface Practitioner {
  id: string;
  name: string;
  role: string;
}

/** Transiciones de estado que expone `POST /:id/status`. */
export type AppointmentStatusCommand = 'CONFIRM' | 'COMPLETE' | 'NO_SHOW';

export interface AppointmentQuery {
  /** ISO, inicio inclusivo. */
  from?: string;
  /** ISO, fin exclusivo. */
  to?: string;
  practitionerId?: string;
  patientId?: string;
  statuses?: readonly AppointmentStatus[];
}

export interface CreateAppointmentInput {
  patientId: string;
  practitionerId?: string | null;
  startsAt: string;
  endsAt?: string;
  durationMinutes?: number;
  reason?: string | null;
  notes?: string | null;
}

export interface UpdateAppointmentInput {
  startsAt?: string;
  endsAt?: string;
  durationMinutes?: number;
  practitionerId?: string | null;
  reason?: string | null;
  notes?: string | null;
}

// ── Reglas del backend que la UI anticipa (la fuente de verdad es el backend) ──

/** Margen para registrar una cita que acaba de empezar. */
export const PAST_SCHEDULING_GRACE_MINUTES = 15;
/** "Atendida" se permite desde una hora antes del inicio. */
export const EARLY_COMPLETION_MINUTES = 60;
export const MIN_DURATION_MINUTES = 5;
export const MAX_DURATION_MINUTES = 8 * 60;
export const MAX_REASON_LENGTH = 200;
export const MAX_NOTES_LENGTH = 2000;
export const MIN_CANCEL_REASON_LENGTH = 3;
export const MAX_CANCEL_REASON_LENGTH = 200;
/** Rango máximo que acepta `GET /api/appointments`. */
export const MAX_RANGE_DAYS = 93;

export const DURATION_OPTIONS = [15, 30, 45, 60, 90] as const;
export const DEFAULT_DURATION_MINUTES = 30;

/** Traslapes y horario: se muestran dentro del formulario, no como toast. */
export const APPOINTMENT_CONFLICT_CODES = ['APPOINTMENT_PRACTITIONER_BUSY', 'APPOINTMENT_PATIENT_BUSY', 'APPOINTMENT_OUTSIDE_BUSINESS_HOURS'] as const;

export const isConflictCode = (code: string): boolean =>
  (APPOINTMENT_CONFLICT_CODES as readonly string[]).includes(code);

export const sortByStart = (items: readonly Appointment[]): Appointment[] =>
  [...items].sort((a, b) => new Date(a.startsAt).getTime() - new Date(b.startsAt).getTime());
