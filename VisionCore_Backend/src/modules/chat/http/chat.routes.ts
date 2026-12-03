import { Router, type RequestHandler } from 'express';
import rateLimit from 'express-rate-limit';
import { asyncHandler } from '../../../shared/http/async-handler';
import type { CustomerChatController, StaffChatController } from './chat.controller';

const limiter = (windowMs: number, limit: number, error: string, code: string) => rateLimit({
    windowMs, limit, standardHeaders: true, legacyHeaders: false,
    message: { status: 'error', error, code },
});

export interface ChatRouterDeps {
    customer: CustomerChatController;
    staff: StaffChatController;
    authenticateStaff: RequestHandler;
    authenticateCustomer: RequestHandler;
}

/**
 * /api/chat
 *   POST /sessions                    público (con límite): el cliente deja sus datos
 *   GET  /me · POST /me/messages      token del cliente: su conversación
 *   GET  /conversations[/:id/messages] · POST /conversations/:id/messages   personal
 */
export const createChatRouter = (deps: ChatRouterDeps): Router => {
    const router = Router();
    const sessions = limiter(15 * 60 * 1000, 10, 'Demasiadas conversaciones nuevas. Espera unos minutos.', 'TOO_MANY_ATTEMPTS');
    const customerMessages = limiter(60 * 1000, 30, 'Estás enviando mensajes muy rápido. Espera un momento.', 'TOO_MANY_MESSAGES');

    router.post('/sessions', sessions, asyncHandler(deps.customer.start));
    router.get('/me', deps.authenticateCustomer, asyncHandler(deps.customer.me));
    router.post('/me/messages', deps.authenticateCustomer, customerMessages, asyncHandler(deps.customer.send));

    router.get('/conversations', deps.authenticateStaff, asyncHandler(deps.staff.list));
    router.get('/conversations/:id/messages', deps.authenticateStaff, asyncHandler(deps.staff.messages));
    router.post('/conversations/:id/messages', deps.authenticateStaff, asyncHandler(deps.staff.send));
    return router;
};
