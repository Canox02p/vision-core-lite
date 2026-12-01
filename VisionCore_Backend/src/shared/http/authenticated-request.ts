import type { Request } from 'express';
import { UnauthenticatedError } from '../domain/errors';
import type { Role } from '../domain/role';
import type { RequestContext } from '../application/request-context';

/** Datos de sesión que el middleware de autenticación deja en el request. */
export interface SessionClaims {
    userId: string;
    email: string;
    role: Role;
}

export interface AuthenticatedRequest extends Request {
    session?: SessionClaims;
}

/** Único traductor request → contexto de caso de uso. */
export const toRequestContext = (req: AuthenticatedRequest): RequestContext => {
    if (!req.session) throw new UnauthenticatedError('Inicia sesión para continuar', 'SESSION_REQUIRED');
    return { actor: { userId: req.session.userId, email: req.session.email, role: req.session.role } };
};

