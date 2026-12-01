import { ValidationError } from '../../../../shared/domain/errors';
import type { RequestContext } from '../../../../shared/application/request-context';
import type { UseCase } from '../../../../shared/application/use-case';
import type { Clock } from '../../../../shared/application/ports/clock';
import type { AppointmentStatus } from '../../domain/appointment-status';
import type { AppointmentReadModel } from '../ports/appointment-read-model';
import type { AppointmentView } from '../appointment.dto';

const DAY_MS = 24 * 60 * 60 * 1000;
export const DEFAULT_RANGE_DAYS = 7;
export const MAX_RANGE_DAYS = 93;
export const MAX_RESULTS = 500;

export interface ListAppointmentsInput {
    ctx: RequestContext;
    from?: Date | undefined;
    to?: Date | undefined;
    practitionerId?: string | undefined;
    patientId?: string | undefined;
    statuses?: readonly AppointmentStatus[] | undefined;
}

/** Agenda en un rango [from, to). Sin rango: desde hoy (UTC) 7 días. */
export class ListAppointments implements UseCase<ListAppointmentsInput, AppointmentView[]> {
    constructor(private readonly deps: { readModel: AppointmentReadModel; clock: Clock }) {}

    async execute(input: ListAppointmentsInput): Promise<AppointmentView[]> {
        const now = this.deps.clock.now();
        const startOfToday = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
        const from = input.from ?? startOfToday;
        const to = input.to ?? new Date(from.getTime() + DEFAULT_RANGE_DAYS * DAY_MS);

        if (to.getTime() <= from.getTime()) {
            throw new ValidationError('El fin del rango debe ser posterior al inicio', 'APPOINTMENT_INVALID_RANGE');
        }
        if (to.getTime() - from.getTime() > MAX_RANGE_DAYS * DAY_MS) {
            throw new ValidationError(`El rango no puede exceder ${MAX_RANGE_DAYS} días`, 'APPOINTMENT_RANGE_TOO_LARGE');
        }

        return this.deps.readModel.list({
            from, to,
            practitionerId: input.practitionerId,
            patientId: input.patientId,
            statuses: input.statuses,
            limit: MAX_RESULTS,
        });
    }
}
