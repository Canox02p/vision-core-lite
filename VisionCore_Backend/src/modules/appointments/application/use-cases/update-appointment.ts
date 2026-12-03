import type { UseCase } from '../../../../shared/application/use-case';
import type { RequestContext } from '../../../../shared/application/request-context';
import type { Clock } from '../../../../shared/application/ports/clock';
import { TimeSlot } from '../../domain/time-slot';
import type { PractitionerDirectory } from '../ports/practitioner-directory';
import type { OpeningHours } from '../ports/opening-hours';
import type { AppointmentView } from '../appointment.dto';
import { assertEligiblePractitioner, assertNoOverlap, assertWithinOpeningHours } from '../policies';
import { loadAppointment, persistAndReport, type PersistDeps } from './shared';

export interface UpdateAppointmentInput {
    ctx: RequestContext;
    id: string;
    startsAt?: Date | undefined;
    endsAt?: Date | undefined;
    durationMinutes?: number | undefined;
    /** null = dejar la cita sin profesional asignado; undefined = no cambiar. */
    practitionerId?: string | null | undefined;
    reason?: string | null | undefined;
    notes?: string | null | undefined;
}

/** Reprograma (horario/profesional) y/o edita motivo y notas. */
export class UpdateAppointment implements UseCase<UpdateAppointmentInput, AppointmentView> {
    constructor(private readonly deps: PersistDeps & { practitioners: PractitionerDirectory; openingHours: OpeningHours; clock: Clock }) {}

    async execute(input: UpdateAppointmentInput): Promise<AppointmentView> {
        const now = this.deps.clock.now();
        const actorId = input.ctx.actor.userId;
        const appointment = await loadAppointment(this.deps.appointments, input.id);

        const timeChanged = input.startsAt !== undefined || input.endsAt !== undefined || input.durationMinutes !== undefined;
        const practitionerChanged = input.practitionerId !== undefined && input.practitionerId !== appointment.practitionerId;

        if (timeChanged || practitionerChanged) {
            const start = input.startsAt ?? appointment.slot.start;
            const slot = input.endsAt
                ? TimeSlot.create(start, input.endsAt)
                : TimeSlot.fromDuration(start, input.durationMinutes ?? appointment.slot.durationMinutes);
            const practitionerId = input.practitionerId === undefined ? appointment.practitionerId : input.practitionerId;

            if (timeChanged) await assertWithinOpeningHours(this.deps.openingHours, slot);

            if (practitionerId && practitionerChanged) {
                assertEligiblePractitioner(await this.deps.practitioners.findById(practitionerId));
            }

            const conflicts = await this.deps.appointments.findOverlapping({
                start: slot.start, end: slot.end, practitionerId, patientId: appointment.patientId, excludeId: appointment.id,
            });
            assertNoOverlap(conflicts, practitionerId, appointment.patientId);

            appointment.reschedule(slot, practitionerId, now, actorId);
        }

        if (input.reason !== undefined || input.notes !== undefined) {
            appointment.updateDetails({ reason: input.reason, notes: input.notes }, now, actorId);
        }

        return persistAndReport(this.deps, appointment);
    }
}
