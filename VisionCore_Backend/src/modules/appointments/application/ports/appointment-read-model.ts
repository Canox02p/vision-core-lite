import type { AppointmentStatus } from '../../domain/appointment-status';
import type { AppointmentView } from '../appointment.dto';

export interface AppointmentListQuery {
    from: Date;
    to: Date;
    practitionerId?: string | undefined;
    patientId?: string | undefined;
    statuses?: readonly AppointmentStatus[] | undefined;
    limit: number;
}

/** Lado de lectura (CQRS ligero): vistas ya enriquecidas con nombres. */
export interface AppointmentReadModel {
    getById(id: string): Promise<AppointmentView | null>;
    /** Citas cuyo inicio cae en [from, to), ordenadas por startsAt asc. */
    list(query: AppointmentListQuery): Promise<AppointmentView[]>;
}
