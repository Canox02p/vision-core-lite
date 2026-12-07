import { Router } from 'express';
import { asyncHandler } from '../../../shared/http/async-handler';
import { ipLimiter } from '../../../shared/http/rate-limit';
import type { PublicBookingController } from './public-booking.controller';

/**
 * /api/public — sin sesión, con límite por IP.
 *   GET  /availability?date=AAAA-MM-DD   horarios libres del día
 *   POST /appointments                   solicitar una cita
 */
export const createPublicBookingRouter = (c: PublicBookingController): Router => {
    const router = Router();
    router.get('/availability',
        ipLimiter(60 * 1000, 60, 'Demasiadas consultas de horarios. Espera un momento.', 'TOO_MANY_REQUESTS'),
        asyncHandler(c.availability));
    router.post('/appointments',
        ipLimiter(60 * 60 * 1000, 5, 'Recibimos varias solicitudes desde tu conexión. Intenta más tarde o escríbenos por chat.', 'TOO_MANY_ATTEMPTS'),
        asyncHandler(c.request));
    return router;
};
