import { BusinessRuleError, ValidationError } from '../../../shared/domain/errors';
import { AppointmentStatus, isActiveStatus } from './appointment-status';
import { TimeSlot } from './time-slot';
import {
    AppointmentEventNames,
    type AppointmentEvent,
    type AppointmentEventName,
    type AppointmentEventPayload,
    type AppointmentPrimitives,
} from './appointment-events';

/** Margen para registrar una cita que acaba de empezar (paciente sin cita previa). */
export const PAST_SCHEDULING_GRACE_MINUTES = 15;
/** Se puede marcar como atendida desde una hora antes de su inicio. */
export const EARLY_COMPLETION_MINUTES = 60;

const MINUTE_MS = 60_000;
const MAX_REASON_LENGTH = 200;
const MAX_NOTES_LENGTH = 2000;
const MIN_CANCEL_REASON_LENGTH = 3;

export interface AppointmentProps {
    id: string;
    patientId: string;
    practitionerId: string | null;
    slot: TimeSlot;
    status: AppointmentStatus;
    reason: string | null;
    notes: string | null;
    cancelReason: string | null;
    cancelledAt: Date | null;
    createdById: string | null;
    createdAt: Date;
    updatedAt: Date;
}

export interface ScheduleAppointmentProps {
    id: string;
    patientId: string;
    practitionerId: string | null;
    slot: TimeSlot;
    reason?: string | null | undefined;
    notes?: string | null | undefined;
    createdById: string | null;
}

export interface AppointmentDetailsChange {
    reason?: string | null | undefined;
    notes?: string | null | undefined;
}

const normalizeText = (value: string | null | undefined, max: number, field: string): string | null => {
    if (value === undefined || value === null) return null;
    const trimmed = value.trim();
    if (trimmed.length === 0) return null;
    if (trimmed.length > max) {
        throw new ValidationError(`El campo "${field}" no puede exceder ${max} caracteres`, 'APPOINTMENT_TEXT_TOO_LONG', { field });
    }
    return trimmed;
};

/**
 * Agregado raíz de la agenda. Encapsula TODAS las reglas de una cita: estados
 * válidos, transiciones y ventanas de tiempo. No sabe nada de Prisma ni HTTP.
 *
 * Máquina de estados:
 *   SCHEDULED ─confirm→ CONFIRMED
 *   SCHEDULED|CONFIRMED ─complete→ COMPLETED
 *   SCHEDULED|CONFIRMED ─markNoShow→ NO_SHOW
 *   SCHEDULED|CONFIRMED ─cancel→ CANCELLED
 *   SCHEDULED|CONFIRMED ─reschedule→ SCHEDULED (debe volver a confirmarse)
 * COMPLETED, CANCELLED y NO_SHOW son finales.
 */
export class Appointment {
    private readonly pendingEvents: AppointmentEvent[] = [];

    private constructor(private props: AppointmentProps) {}

    // ── Fábricas ──────────────────────────────────────────────────────────────

    static schedule(input: ScheduleAppointmentProps, now: Date): Appointment {
        if (input.slot.start.getTime() < now.getTime() - PAST_SCHEDULING_GRACE_MINUTES * MINUTE_MS) {
            throw new BusinessRuleError('No se puede agendar una cita en el pasado', 'APPOINTMENT_IN_PAST');
        }
        const appointment = new Appointment({
            id: input.id,
            patientId: input.patientId,
            practitionerId: input.practitionerId,
            slot: input.slot,
            status: AppointmentStatus.SCHEDULED,
            reason: normalizeText(input.reason, MAX_REASON_LENGTH, 'motivo'),
            notes: normalizeText(input.notes, MAX_NOTES_LENGTH, 'notas'),
            cancelReason: null,
            cancelledAt: null,
            createdById: input.createdById,
            createdAt: now,
            updatedAt: now,
        });
        appointment.record(AppointmentEventNames.Scheduled, input.createdById, now, {});
        return appointment;
    }

    /** Rehidrata desde persistencia. No valida ni emite eventos. */
    static restore(props: AppointmentProps): Appointment {
        return new Appointment({ ...props });
    }

    // ── Lectura ───────────────────────────────────────────────────────────────

    get id(): string { return this.props.id; }
    get patientId(): string { return this.props.patientId; }
    get practitionerId(): string | null { return this.props.practitionerId; }
    get slot(): TimeSlot { return this.props.slot; }
    get status(): AppointmentStatus { return this.props.status; }
    get reason(): string | null { return this.props.reason; }
    get notes(): string | null { return this.props.notes; }
    get cancelReason(): string | null { return this.props.cancelReason; }
    get cancelledAt(): Date | null { return this.props.cancelledAt; }
    get createdById(): string | null { return this.props.createdById; }
    get createdAt(): Date { return this.props.createdAt; }
    get updatedAt(): Date { return this.props.updatedAt; }
    get isActive(): boolean { return isActiveStatus(this.props.status); }

    // ── Comportamiento ────────────────────────────────────────────────────────

    /**
     * Cambia horario y/o profesional. Si algo cambió, la cita vuelve a
     * SCHEDULED (una confirmación previa ya no aplica al nuevo horario).
     */
    reschedule(slot: TimeSlot, practitionerId: string | null, now: Date, actorId: string | null): void {
        this.assertActive('reprogramar');
        const slotChanged = !slot.equals(this.props.slot);
        const practitionerChanged = practitionerId !== this.props.practitionerId;
        if (!slotChanged && !practitionerChanged) return;
        if (slotChanged && slot.start.getTime() < now.getTime() - PAST_SCHEDULING_GRACE_MINUTES * MINUTE_MS) {
            throw new BusinessRuleError('No se puede mover una cita al pasado', 'APPOINTMENT_IN_PAST');
        }
        const previous = this.props.slot;
        const previousStatus = this.props.status;
        this.props = { ...this.props, slot, practitionerId, status: AppointmentStatus.SCHEDULED, updatedAt: now };
        this.record(AppointmentEventNames.Updated, actorId, now, {
            previousStatus,
            previousStartsAt: previous.start.toISOString(),
            previousEndsAt: previous.end.toISOString(),
        });
    }

    updateDetails(change: AppointmentDetailsChange, now: Date, actorId: string | null): void {
        this.assertActive('editar');
        const reason = change.reason === undefined ? this.props.reason : normalizeText(change.reason, MAX_REASON_LENGTH, 'motivo');
        const notes = change.notes === undefined ? this.props.notes : normalizeText(change.notes, MAX_NOTES_LENGTH, 'notas');
        if (reason === this.props.reason && notes === this.props.notes) return;
        this.props = { ...this.props, reason, notes, updatedAt: now };
        this.record(AppointmentEventNames.Updated, actorId, now, {});
    }

    confirm(now: Date, actorId: string | null): void {
        if (this.props.status !== AppointmentStatus.SCHEDULED) {
            throw new BusinessRuleError('Solo se puede confirmar una cita agendada', 'APPOINTMENT_INVALID_TRANSITION', {
                from: this.props.status, to: AppointmentStatus.CONFIRMED,
            });
        }
        this.transition(AppointmentStatus.CONFIRMED, now, actorId);
    }

    complete(now: Date, actorId: string | null): void {
        this.assertActive('marcar como atendida');
        if (now.getTime() < this.props.slot.start.getTime() - EARLY_COMPLETION_MINUTES * MINUTE_MS) {
            throw new BusinessRuleError('Aún no se puede marcar como atendida una cita futura', 'APPOINTMENT_NOT_STARTED');
        }
        this.transition(AppointmentStatus.COMPLETED, now, actorId);
    }

    markNoShow(now: Date, actorId: string | null): void {
        this.assertActive('marcar como inasistencia');
        if (now.getTime() < this.props.slot.start.getTime()) {
            throw new BusinessRuleError('No se puede marcar inasistencia antes de la hora de la cita', 'APPOINTMENT_NOT_STARTED');
        }
        this.transition(AppointmentStatus.NO_SHOW, now, actorId);
    }

    cancel(reason: string, now: Date, actorId: string | null): void {
        this.assertActive('cancelar');
        const normalized = normalizeText(reason, MAX_REASON_LENGTH, 'motivo de cancelación');
        if (!normalized || normalized.length < MIN_CANCEL_REASON_LENGTH) {
            throw new ValidationError('Indica el motivo de la cancelación', 'APPOINTMENT_CANCEL_REASON_REQUIRED');
        }
        const previousStatus = this.props.status;
        this.props = {
            ...this.props,
            status: AppointmentStatus.CANCELLED,
            cancelReason: normalized,
            cancelledAt: now,
            updatedAt: now,
        };
        this.record(AppointmentEventNames.Cancelled, actorId, now, { previousStatus });
    }

    /** Entrega y vacía los eventos pendientes (los publica el caso de uso tras guardar). */
    pullEvents(): AppointmentEvent[] {
        return this.pendingEvents.splice(0, this.pendingEvents.length);
    }

    toPrimitives(): AppointmentPrimitives {
        const p = this.props;
        return {
            id: p.id,
            patientId: p.patientId,
            practitionerId: p.practitionerId,
            startsAt: p.slot.start.toISOString(),
            endsAt: p.slot.end.toISOString(),
            status: p.status,
            reason: p.reason,
            notes: p.notes,
            cancelReason: p.cancelReason,
            cancelledAt: p.cancelledAt ? p.cancelledAt.toISOString() : null,
            createdById: p.createdById,
            createdAt: p.createdAt.toISOString(),
            updatedAt: p.updatedAt.toISOString(),
        };
    }

    // ── Internos ──────────────────────────────────────────────────────────────

    private assertActive(action: string): void {
        if (!isActiveStatus(this.props.status)) {
            throw new BusinessRuleError(
                `No se puede ${action} una cita en estado ${this.props.status}`,
                'APPOINTMENT_INVALID_TRANSITION',
                { from: this.props.status },
            );
        }
    }

    private transition(to: AppointmentStatus, now: Date, actorId: string | null): void {
        const previousStatus = this.props.status;
        this.props = { ...this.props, status: to, updatedAt: now };
        this.record(AppointmentEventNames.StatusChanged, actorId, now, { previousStatus });
    }

    private record(
        name: AppointmentEventName,
        actorId: string | null,
        now: Date,
        extra: Omit<AppointmentEventPayload, 'appointment'>,
    ): void {
        this.pendingEvents.push({
            name,
            occurredAt: now,
            actorId,
            payload: { appointment: this.toPrimitives(), ...extra },
        });
    }
}
