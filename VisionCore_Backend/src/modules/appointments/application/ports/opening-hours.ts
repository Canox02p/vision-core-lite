/** Horario de atención de la clínica, visto desde la agenda. */
export interface OpeningHours {
    /** null si [start, end) cabe en el horario; si no, el motivo legible. */
    violation(start: Date, end: Date): Promise<string | null>;
}
