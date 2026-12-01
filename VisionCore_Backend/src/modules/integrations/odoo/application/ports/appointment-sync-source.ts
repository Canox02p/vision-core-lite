/** Datos adicionales que la sincronización necesita y que el evento no trae. */
export interface AppointmentSyncSource {
    getPatient(patientId: string): Promise<{ id: string; name: string; phone: string | null; email: string | null } | null>;
    getPractitionerName(userId: string): Promise<string | null>;
}
