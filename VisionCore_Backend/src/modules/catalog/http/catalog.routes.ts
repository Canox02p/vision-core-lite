import { Router } from 'express';
import { asyncHandler } from '../../../shared/http/async-handler';
import { ipLimiter } from '../../../shared/http/rate-limit';
import type { PublicCatalogController, StaffCatalogController } from './catalog.controller';

/** /api/public/catalog — sin sesión, con límite por IP. */
export const createPublicCatalogRouter = (c: PublicCatalogController): Router => {
    const router = Router();
    router.get('/', ipLimiter(60 * 1000, 120, 'Demasiadas consultas al catálogo. Espera un momento.', 'TOO_MANY_REQUESTS'), asyncHandler(c.list));
    return router;
};

/** /api/catalog — personal (la autenticación se aplica al montar el router). */
export const createStaffCatalogRouter = (c: StaffCatalogController): Router => {
    const router = Router();
    router.get('/', asyncHandler(c.list));
    router.post('/', asyncHandler(c.create));
    router.get('/:id', asyncHandler(c.get));
    router.patch('/:id', asyncHandler(c.update));
    return router;
};
