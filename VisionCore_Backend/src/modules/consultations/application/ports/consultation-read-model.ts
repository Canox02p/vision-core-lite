import type { ConsultationView } from '../consultation.dto';

export interface ConsultationReadModel {
    getById(id: string): Promise<ConsultationView | null>;
    /** Más recientes primero. */
    list(query: { patientId?: string | undefined; limit: number }): Promise<ConsultationView[]>;
}
