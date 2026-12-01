import type { Appointment } from './appointment';

export interface OverlapCriteria {
    start: Date;
    end: Date;
    /** Busca choques con la agenda de este profesional… */
    practitionerId?: string | null | undefined;
    /** …o con otras citas del mismo paciente. */
    patientId?: string | undefined;
    /** Ignora esta cita (al reprogramar). */
    excludeId?: string | undefined;
}

/** Puerto de persistencia del agregado (lado de escritura). */
export interface AppointmentRepository {
    findById(id: string): Promise<Appointment | null>;
    /**
     * Citas ACTIVAS (SCHEDULED/CONFIRMED) que se traslapan con
     * [start, end) y que comparten profesional O paciente con el criterio.
     */
    findOverlapping(criteria: OverlapCriteria): Promise<Appointment[]>;
    /** Inserta o actualiza (upsert por id). */
    save(appointment: Appointment): Promise<void>;
}
