import type { Consultation } from './consultation';

export interface ConsultationRepository {
    save(consultation: Consultation): Promise<void>;
}
