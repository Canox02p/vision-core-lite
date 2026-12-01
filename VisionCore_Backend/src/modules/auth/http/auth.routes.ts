import { Router, type RequestHandler } from 'express';
import { asyncHandler } from '../../../shared/http/async-handler';
import type { AuthController } from './auth.controller';

export const createAuthRouter = (controller: AuthController, authenticate: RequestHandler): Router => {
    const router = Router();
    router.post('/login', asyncHandler(controller.login));
    router.get('/me', authenticate, asyncHandler(controller.me));
    return router;
};
