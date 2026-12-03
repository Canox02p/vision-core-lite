import type { NextFunction, Response } from 'express';
import type { AuthenticatedRequest } from '../../../shared/http/authenticated-request';
import type { TokenService } from '../application/ports/token-service';

/** Exige `Authorization: Bearer <token>` válido y deja la sesión en req.session. */
export const createAuthenticate = (tokens: TokenService) =>
    (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
        const header = req.headers.authorization;
        const token = header?.startsWith('Bearer ') ? header.slice(7).trim() : '';
        const claims = token ? tokens.verify(token) : null;
        if (!claims) {
            return res.status(401).json({
                status: 'error',
                error: 'Tu sesión no es válida o expiró. Inicia sesión de nuevo.',
                code: 'SESSION_INVALID',
            });
        }
        req.session = { userId: claims.userId, email: claims.email, role: claims.role };
        next();
    };
