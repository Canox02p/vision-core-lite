import type { UseCase } from '../../../../shared/application/use-case';
import type { RequestContext } from '../../../../shared/application/request-context';
import type { Clock } from '../../../../shared/application/ports/clock';
import type { AppointmentView } from '../appointment.dto';
import { loadAppointment, persistAndReport, type PersistDeps } from './shared';

export interface CancelAppointmentInput {
    ctx: RequestContext;
    id: string;
    reason: string;
}

export class CancelAppointment implements UseCase<CancelAppointmentInput, AppointmentView> {
    constructor(private readonly deps: PersistDeps & { clock: Clock }) {}

    async execute(input: CancelAppointmentInput): Promise<AppointmentView> {
        const appointment = await loadAppointment(this.deps.appointments, input.id);
        appointment.cancel(input.reason, this.deps.clock.now(), input.ctx.actor.userId);
        return persistAndReport(this.deps, appointment);
    }
}
