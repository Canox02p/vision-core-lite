import type { DomainEvent } from '../../../shared/domain/domain-event';

export const PatientEventNames = {
    Registered: 'patient.registered',
    Updated: 'patient.updated',
    Archived: 'patient.archived',
} as const;

export type PatientEventName = typeof PatientEventNames[keyof typeof PatientEventNames];

export type PatientEvent = DomainEvent<PatientEventName, { patient: { id: string; name: string } }>;
