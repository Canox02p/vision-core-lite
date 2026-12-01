import { Router } from 'express';
import { asyncHandler } from '../../../shared/http/async-handler';
import type { AppointmentController } from './appointment.controller';

/**
 * La autenticación se aplica al montar el router (ver app.ts); aquí solo se
 * declaran las rutas del módulo.
 */
export function createAppointmentsRouter(controller: AppointmentController): Router {
    const router = Router();

    router.get('/', asyncHandler(controller.list));
    router.post('/', asyncHandler(controller.create));

    // Debe ir antes de '/:id': si no, Express trataría "practitioners" como id.
    router.get('/practitioners', asyncHandler(controller.listPractitioners));

    router.get('/:id', asyncHandler(controller.getById));
    router.patch('/:id', asyncHandler(controller.update));
    router.post('/:id/status', asyncHandler(controller.changeStatus));
    router.post('/:id/cancel', asyncHandler(controller.cancel));

    return router;
}
