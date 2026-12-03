import type { NextFunction, Request, Response } from 'express';
import { UnauthenticatedError } from '../../../shared/domain/errors';
import type { CustomerTokenService } from '../application/ports';

export interface CustomerChatRequest extends Request {
    chatCustomer?: { conversationId: string };
}

/** Exige el token del CLIENTE del chat (no sirve el del personal). */
export const createCustomerAuthenticate = (tokens: CustomerTokenService) =>
    (req: CustomerChatRequest, res: Response, next: NextFunction) => {
        const header = req.headers.authorization;
        const token = header?.startsWith('Bearer ') ? header.slice(7).trim() : '';
        const claims = token ? tokens.verify(token) : null;
        if (!claims) {
            return res.status(401).json({
                status: 'error',
                error: 'Tu sesión de chat expiró. Vuelve a escribir tus datos.',
                code: 'CHAT_SESSION_INVALID',
            });
        }
        req.chatCustomer = { conversationId: claims.conversationId };
        next();
    };

export const customerOf = (req: CustomerChatRequest): { conversationId: string } => {
    if (!req.chatCustomer) throw new UnauthenticatedError('Inicia el chat para continuar', 'CHAT_SESSION_REQUIRED');
    return req.chatCustomer;
};
