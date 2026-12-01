import { ForbiddenError } from '../domain/errors';
import type { Role } from '../domain/role';
import type { RequestContext } from './request-context';

/**
 * Política de acceso por rol. Vive en la capa de aplicación (no en un
 * middleware) para que la regla viaje con el caso de uso a cualquier entrega.
 */
export const assertRole = (
    ctx: RequestContext,
    allowed: readonly Role[],
    message = 'No tienes permiso para realizar esta acción',
): void => {
    if (!allowed.includes(ctx.actor.role)) throw new ForbiddenError(message, 'ROLE_FORBIDDEN');
};
