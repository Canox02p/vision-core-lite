import type { Role } from '../../../shared/domain/role';

export type AppointmentStatusName = 'SCHEDULED' | 'CONFIRMED' | 'COMPLETED' | 'CANCELLED' | 'NO_SHOW';

export interface UpcomingAppointmentRow {
    id: string;
    startsAt: Date;
    endsAt: Date;
    status: AppointmentStatusName;
    reason: string | null;
    patient: { id: string; name: string };
    practitioner: { id: string; name: string } | null;
}

/** Consultas agregadas de solo lectura para el panel. */
export interface DashboardReadModel {
    appointmentsStartingBetween(from: Date, to: Date): Promise<Array<{ startsAt: Date; status: AppointmentStatusName }>>;
    countNewPatients(from: Date, to: Date): Promise<number>;
    countConsultations(from: Date, to: Date): Promise<number>;
    upcoming(from: Date, limit: number): Promise<UpcomingAppointmentRow[]>;
}

export interface ClinicTimezone {
    timezone(): Promise<string>;
}

export interface PendingFollowUps {
    count(): Promise<number>;
}

export type { Role };
