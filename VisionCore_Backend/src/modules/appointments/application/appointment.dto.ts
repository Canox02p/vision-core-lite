import type { AppointmentStatus } from '../domain/appointment-status';

/** Vista de lectura que devuelve la API (fechas en ISO 8601 UTC). */
export interface AppointmentView {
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
    patient: { id: string; name: string; phone: string | null; email: string | null };
    practitioner: { id: string; name: string } | null;
}
