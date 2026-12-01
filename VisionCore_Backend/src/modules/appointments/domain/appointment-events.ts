import type { DomainEvent } from '../../../shared/domain/domain-event';
import type { AppointmentStatus } from './appointment-status';

export const AppointmentEventNames = {
    Scheduled: 'appointment.scheduled',
    Updated: 'appointment.updated',
    StatusChanged: 'appointment.status_changed',
    Cancelled: 'appointment.cancelled',
} as const;

export type AppointmentEventName = typeof AppointmentEventNames[keyof typeof AppointmentEventNames];

/**
 * Foto serializable (fechas ISO) de la cita al momento del evento. Los
 * suscriptores (Odoo, recordatorios…) trabajan con esto sin consultar la BD
 * del módulo, y sirve tal cual para un outbox persistente en el futuro.
 */
export interface AppointmentPrimitives {
    id: string;
    patientId: string;
    practitionerId: string | null;
    startsAt: string;
    endsAt: string;
    status: AppointmentStatus;
    reason: string | null;
    notes: string | null;
    cancelReason: string | null;
    cancelledAt: string | null;
    createdById: string | null;
    createdAt: string;
    updatedAt: string;
}

export interface AppointmentEventPayload {
    appointment: AppointmentPrimitives;
    previousStatus?: AppointmentStatus;
    previousStartsAt?: string;
    previousEndsAt?: string;
}

export type AppointmentEvent = DomainEvent<AppointmentEventName, AppointmentEventPayload>;
