import type { Response } from 'express';
import type { UseCase } from '../../../shared/application/use-case';
import type { RequestContext } from '../../../shared/application/request-context';
import { toRequestContext, type AuthenticatedRequest } from '../../../shared/http/authenticated-request';
import { parseOrThrow } from '../../../shared/http/validate';
import type { AppointmentView } from '../application/appointment.dto';
import type {
    CancelAppointmentInput,
    ChangeAppointmentStatusInput,
    GetAppointmentInput,
    ListAppointmentsInput,
    PractitionerOption,
    ScheduleAppointmentInput,
    UpdateAppointmentInput,
} from '../application/use-cases';
import {
    appointmentIdParamsSchema,
    cancelAppointmentSchema,
    changeStatusSchema,
    createAppointmentSchema,
    listAppointmentsQuerySchema,
    updateAppointmentSchema,
} from './appointment.schemas';

export interface AppointmentUseCases {
    schedule: UseCase<ScheduleAppointmentInput, AppointmentView>;
    update: UseCase<UpdateAppointmentInput, AppointmentView>;
    changeStatus: UseCase<ChangeAppointmentStatusInput, AppointmentView>;
    cancel: UseCase<CancelAppointmentInput, AppointmentView>;
    get: UseCase<GetAppointmentInput, AppointmentView>;
    list: UseCase<ListAppointmentsInput, AppointmentView[]>;
    listPractitioners: UseCase<{ ctx: RequestContext }, PractitionerOption[]>;
}

/** Sin lógica de negocio: contexto → validación de forma → caso de uso → respuesta. */
export class AppointmentController {
    constructor(private readonly useCases: AppointmentUseCases) {}

    list = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
        const ctx = toRequestContext(req);
        const q = parseOrThrow(listAppointmentsQuerySchema, req.query);
        const data = await this.useCases.list.execute({
            ctx, from: q.from, to: q.to, practitionerId: q.practitionerId, patientId: q.patientId, statuses: q.status,
        });
        res.json({ status: 'success', data });
    };

    listPractitioners = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
        res.json({ status: 'success', data: await this.useCases.listPractitioners.execute({ ctx: toRequestContext(req) }) });
    };

    getById = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
        const ctx = toRequestContext(req);
        const { id } = parseOrThrow(appointmentIdParamsSchema, req.params);
        res.json({ status: 'success', data: await this.useCases.get.execute({ ctx, id }) });
    };

    create = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
        const ctx = toRequestContext(req);
        const body = parseOrThrow(createAppointmentSchema, req.body);
        const data = await this.useCases.schedule.execute({ ctx, ...body });
        res.status(201).json({ status: 'success', message: 'Cita agendada correctamente', data });
    };

    update = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
        const ctx = toRequestContext(req);
        const { id } = parseOrThrow(appointmentIdParamsSchema, req.params);
        const body = parseOrThrow(updateAppointmentSchema, req.body);
        res.json({ status: 'success', data: await this.useCases.update.execute({ ctx, id, ...body }) });
    };

    changeStatus = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
        const ctx = toRequestContext(req);
        const { id } = parseOrThrow(appointmentIdParamsSchema, req.params);
        const { action } = parseOrThrow(changeStatusSchema, req.body);
        res.json({ status: 'success', data: await this.useCases.changeStatus.execute({ ctx, id, action }) });
    };

    cancel = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
        const ctx = toRequestContext(req);
        const { id } = parseOrThrow(appointmentIdParamsSchema, req.params);
        const { reason } = parseOrThrow(cancelAppointmentSchema, req.body);
        res.json({ status: 'success', data: await this.useCases.cancel.execute({ ctx, id, reason }) });
    };
}
