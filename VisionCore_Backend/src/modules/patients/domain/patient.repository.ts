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
    /**
     * Pacientes ACTIVOS cuyo teléfono, contando solo dígitos, termina en
     * `lastDigits` (así "55-1234-5678" y "+52 55 1234 5678" coinciden).
     */
    findActiveByPhoneDigits(lastDigits: string, limit: number): Promise<Patient[]>;
    save(patient: Patient): Promise<void>;
}
