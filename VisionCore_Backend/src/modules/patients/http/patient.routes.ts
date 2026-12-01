import { Router } from 'express';
import { asyncHandler } from '../../../shared/http/async-handler';
import type { PatientController } from './patient.controller';

export const createPatientsRouter = (c: PatientController): Router => {
    const router = Router();
    router.get('/', asyncHandler(c.list));
    router.post('/', asyncHandler(c.create));
    router.get('/:id', asyncHandler(c.get));
    router.patch('/:id', asyncHandler(c.update));
    router.post('/:id/archive', asyncHandler(c.archive));
    return router;
};
