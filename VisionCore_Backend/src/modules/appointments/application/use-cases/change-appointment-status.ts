import type { UseCase } from '../../../../shared/application/use-case';
import type { RequestContext } from '../../../../shared/application/request-context';
import type { Clock } from '../../../../shared/application/ports/clock';
import type { AppointmentView } from '../appointment.dto';
import { loadAppointment, persistAndReport, type PersistDeps } from './shared';

export const STATUS_ACTIONS = ['CONFIRM', 'COMPLETE', 'NO_SHOW'] as const;
export type AppointmentStatusAction = typeof STATUS_ACTIONS[number];

export interface ChangeAppointmentStatusInput {
    ctx: RequestContext;
    id: string;
    action: AppointmentStatusAction;
}

export class ChangeAppointmentStatus implements UseCase<ChangeAppointmentStatusInput, AppointmentView> {
    constructor(private readonly deps: PersistDeps & { clock: Clock }) {}

    async execute(input: ChangeAppointmentStatusInput): Promise<AppointmentView> {
        const now = this.deps.clock.now();
        const actorId = input.ctx.actor.userId;
        const appointment = await loadAppointment(this.deps.appointments, input.id);
        switch (input.action) {
            case 'CONFIRM': appointment.confirm(now, actorId); break;
            case 'COMPLETE': appointment.complete(now, actorId); break;
            case 'NO_SHOW': appointment.markNoShow(now, actorId); break;
        }
        return persistAndReport(this.deps, appointment);
    }
}
