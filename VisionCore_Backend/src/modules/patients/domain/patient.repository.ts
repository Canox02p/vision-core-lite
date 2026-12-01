import type { Patient } from './patient';

export interface PatientListCriteria {
    /** Busca por nombre, teléfono o correo (sin distinguir mayúsculas). */
    search?: string | undefined;
    includeArchived?: boolean | undefined;
    limit: number;
}

export interface PatientRepository {
    findById(id: string): Promise<Patient | null>;
    list(criteria: PatientListCriteria): Promise<Patient[]>;
    save(patient: Patient): Promise<void>;
}
