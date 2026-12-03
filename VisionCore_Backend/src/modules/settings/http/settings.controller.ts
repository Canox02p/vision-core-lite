import type { Response } from 'express';
import { parseOrThrow } from '../../../shared/http/validate';
import { toRequestContext, type AuthenticatedRequest } from '../../../shared/http/authenticated-request';
import type { GetClinicSettings, UpdateClinicSettings } from '../application/use-cases/settings-use-cases';
import { updateSettingsSchema } from './settings.schemas';

export class SettingsController {
    constructor(private readonly uc: { get: GetClinicSettings; update: UpdateClinicSettings }) {}

    get = async (_req: AuthenticatedRequest, res: Response) => {
        res.json({ status: 'success', data: await this.uc.get.execute() });
    };

    update = async (req: AuthenticatedRequest, res: Response) => {
        const body = parseOrThrow(updateSettingsSchema, req.body ?? {});
        res.json({ status: 'success', data: await this.uc.update.execute({ ctx: toRequestContext(req), ...body }) });
    };
}
