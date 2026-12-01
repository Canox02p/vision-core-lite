import { NotFoundError } from '../../../../shared/domain/errors';
import type { RequestContext } from '../../../../shared/application/request-context';
import type { UseCase } from '../../../../shared/application/use-case';
import type { AppointmentReadModel } from '../ports/appointment-read-model';
import type { AppointmentView } from '../appointment.dto';

export interface GetAppointmentInput {
    ctx: RequestContext;
    id: string;
}

export class GetAppointment implements UseCase<GetAppointmentInput, AppointmentView> {
    constructor(private readonly deps: { readModel: AppointmentReadModel }) {}

    async execute({ id }: GetAppointmentInput): Promise<AppointmentView> {
        const view = await this.deps.readModel.getById(id);
        if (!view) throw new NotFoundError('Cita no encontrada', 'APPOINTMENT_NOT_FOUND');
        return view;
    }
}
