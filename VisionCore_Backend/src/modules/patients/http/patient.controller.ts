import type { Response } from 'express';
import { parseOrThrow } from '../../../shared/http/validate';
import { toRequestContext, type AuthenticatedRequest } from '../../../shared/http/authenticated-request';
import type { ArchivePatient, GetPatient, ListPatients, RegisterPatient, UpdatePatient } from '../application/use-cases/patient-use-cases';
import { createPatientSchema, idParam, listPatientsQuery, updatePatientSchema } from './patient.schemas';

/** Sin lógica de negocio: contexto → validación de forma → caso de uso → respuesta. */
export class PatientController {
    constructor(private readonly uc: {
        register: RegisterPatient;
        update: UpdatePatient;
        get: GetPatient;
        list: ListPatients;
        archive: ArchivePatient;
    }) {}

    list = async (req: AuthenticatedRequest, res: Response) => {
        const q = parseOrThrow(listPatientsQuery, req.query);
        res.json({ status: 'success', data: await this.uc.list.execute({ ctx: toRequestContext(req), ...q }) });
    };

    get = async (req: AuthenticatedRequest, res: Response) => {
        const { id } = parseOrThrow(idParam, req.params);
        res.json({ status: 'success', data: await this.uc.get.execute({ ctx: toRequestContext(req), id }) });
    };

    create = async (req: AuthenticatedRequest, res: Response) => {
        const body = parseOrThrow(createPatientSchema, req.body ?? {});
        const data = await this.uc.register.execute({ ctx: toRequestContext(req), ...body });
        res.status(201).json({ status: 'success', message: 'Paciente registrado', data });
    };

    update = async (req: AuthenticatedRequest, res: Response) => {
        const { id } = parseOrThrow(idParam, req.params);
        const body = parseOrThrow(updatePatientSchema, req.body ?? {});
        res.json({ status: 'success', data: await this.uc.update.execute({ ctx: toRequestContext(req), id, ...body }) });
    };

    archive = async (req: AuthenticatedRequest, res: Response) => {
        const { id } = parseOrThrow(idParam, req.params);
        res.json({ status: 'success', data: await this.uc.archive.execute({ ctx: toRequestContext(req), id }) });
    };
}
