export interface DueFollowUpRow {
    patient: { id: string; name: string; phone: string | null; email: string | null };
    lastConsultationAt: Date;
    nextVisit: Date;
}

/**
 * Pacientes cuya ÚLTIMA consulta sugiere una revisión antes de `until` y que no
 * tienen una cita activa a partir de `now` (ya agendados = ya atendidos).
 */
export interface FollowUpReadModel {
    listDue(query: { until: Date; now: Date; limit: number }): Promise<DueFollowUpRow[]>;
    countDue(query: { until: Date; now: Date }): Promise<number>;
}

export interface ClinicTimezone {
    timezone(): Promise<string>;
}
