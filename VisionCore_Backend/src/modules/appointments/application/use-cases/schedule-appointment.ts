import { NotFoundError } from '../../../../shared/domain/errors';
import type { UseCase } from '../../../../shared/application/use-case';
import type { RequestContext } from '../../../../shared/application/request-context';
import type { Clock } from '../../../../shared/application/ports/clock';
import type { IdGenerator } from '../../../../shared/application/ports/id-generator';
import { Appointment } from '../../domain/appointment';
import { DEFAULT_DURATION_MINUTES, TimeSlot } from '../../domain/time-slot';
import type { PatientDirectory } from '../ports/patient-directory';
import type { PractitionerDirectory } from '../ports/practitioner-directory';
import type { OpeningHours } from '../ports/opening-hours';
import type { AppointmentView } from '../appointment.dto';
import { assertEligiblePractitioner, assertNoOverlap, assertWithinOpeningHours } from '../policies';
import { persistAndReport, type PersistDeps } from './shared';

export interface ScheduleAppointmentInput {
    ctx: RequestContext;
    patientId: string;
    practitionerId?: string | null | undefined;
    startsAt: Date;
    /** Usar endsAt o durationMinutes (si faltan ambos: 30 min). */
    endsAt?: Date | undefined;
    durationMinutes?: number | undefined;
    reason?: string | null | undefined;
    notes?: string | null | undefined;
}

export interface ScheduleAppointmentDeps extends PersistDeps {
    patients: PatientDirectory;
    practitioners: PractitionerDirectory;
    openingHours: OpeningHours;
    clock: Clock;
    ids: IdGenerator;
}

export class ScheduleAppointment implements UseCase<ScheduleAppointmentInput, AppointmentView> {
    constructor(private readonly deps: ScheduleAppointmentDeps) {}

    async execute(input: ScheduleAppointmentInput): Promise<AppointmentView> {
        const now = this.deps.clock.now();
        const slot = input.endsAt
            ? TimeSlot.create(input.startsAt, input.endsAt)
            : TimeSlot.fromDuration(input.startsAt, input.durationMinutes ?? DEFAULT_DURATION_MINUTES);

        await assertWithinOpeningHours(this.deps.openingHours, slot);

        const patient = await this.deps.patients.findActiveById(input.patientId);
        if (!patient) throw new NotFoundError('Paciente no encontrado', 'PATIENT_NOT_FOUND');

        const practitionerId = input.practitionerId ?? null;
        if (practitionerId) assertEligiblePractitioner(await this.deps.practitioners.findById(practitionerId));

        const conflicts = await this.deps.appointments.findOverlapping({
            start: slot.start, end: slot.end, practitionerId, patientId: patient.id,
        });
        assertNoOverlap(conflicts, practitionerId, patient.id);

        const appointment = Appointment.schedule({
            id: this.deps.ids.next(),
            patientId: patient.id,
            practitionerId,
            slot,
            reason: input.reason,
            notes: input.notes,
            createdById: input.ctx.actor.userId,
        }, now);

        return persistAndReport(this.deps, appointment);
    }
}
