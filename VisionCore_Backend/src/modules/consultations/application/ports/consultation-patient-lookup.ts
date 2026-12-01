/** Lo único que Consultas necesita saber de un paciente. */
export interface ConsultationPatientLookup {
    findActive(patientId: string): Promise<{ id: string; name: string } | null>;
}
