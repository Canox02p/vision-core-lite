import type { DomainEvent } from '../../../shared/domain/domain-event';

export const ConsultationEventNames = {
    Recorded: 'consultation.recorded',
} as const;

/** Sin datos clínicos: solo lo necesario para que otros módulos reaccionen. */
export type ConsultationRecordedEvent = DomainEvent<'consultation.recorded', {
    consultation: { id: string; patientId: string; patientName: string; doctorId: string | null };
}>;
