export interface PatientSummary {
    id: string;
    name: string;
    phone: string | null;
    email: string | null;
}

/** Acceso de solo lectura a pacientes (lo implementa infraestructura). */
export interface PatientDirectory {
    /** Paciente NO archivado; null si no existe. */
    findActiveById(patientId: string): Promise<PatientSummary | null>;
}
