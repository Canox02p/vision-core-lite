import type { Response } from 'express';
import { parseOrThrow } from '../../../shared/http/validate';
import { toRequestContext, type AuthenticatedRequest } from '../../../shared/http/authenticated-request';
import type { ListConsultations, RecordConsultation } from '../application/use-cases/consultation-use-cases';
import { listConsultationsQuery, recordConsultationSchema } from './consultation.schemas';

export class ConsultationController {
    constructor(private readonly uc: { record: RecordConsultation; list: ListConsultations }) {}

    list = async (req: AuthenticatedRequest, res: Response) => {
        const { patientId } = parseOrThrow(listConsultationsQuery, req.query);
        res.json({ status: 'success', data: await this.uc.list.execute({ ctx: toRequestContext(req), patientId }) });
    };

    create = async (req: AuthenticatedRequest, res: Response) => {
        const body = parseOrThrow(recordConsultationSchema, req.body ?? {});
        const data = await this.uc.record.execute({ ctx: toRequestContext(req), ...body });
        res.status(201).json({ status: 'success', message: 'Consulta registrada', data });
    };
}
