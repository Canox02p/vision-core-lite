/**
 * Liga una solicitud pública (nombre + teléfono, sin cuenta) con un expediente:
 * usa el existente si coincide o crea uno nuevo. Lo implementa el módulo de
 * pacientes; la agenda no sabe cómo. Nunca devuelve datos del expediente.
 */
export interface PatientRegistry {
    findOrRegister(input: { name: string; phone: string; email: string | null; channel: string }): Promise<{ patientId: string; created: boolean }>;
}
