import { Router } from 'express';
import { asyncHandler } from '../../../shared/http/async-handler';
import type { ConsultationController } from './consultation.controller';

export const createConsultationsRouter = (c: ConsultationController): Router => {
    const router = Router();
    router.get('/', asyncHandler(c.list));
    router.post('/', asyncHandler(c.create));
    return router;
};
