import { Router } from 'express';
import { asyncHandler } from '../../../shared/http/async-handler';
import type { SettingsController } from './settings.controller';

export const createSettingsRouter = (c: SettingsController): Router => {
    const router = Router();
    router.get('/', asyncHandler(c.get));
    router.put('/', asyncHandler(c.update));
    return router;
};
