import { createHmac } from 'node:crypto';
import jwt from 'jsonwebtoken';
import type { CustomerTokenService } from '../application/ports';

const AUDIENCE = 'visioncore-chat-customer';
const TOKEN_TYPE = 'chat-customer';
const DEFAULT_TTL_SECONDS = 90 * 24 * 60 * 60; // el cliente regresa a su chat durante 90 días

/**
 * Token del cliente del chat. Se firma con una llave DERIVADA de JWT_SECRET:
 * un token de cliente nunca valida como sesión del personal (ni al revés),
 * aunque compartan el secreto de la instalación.
 */
export class JwtCustomerTokenService implements CustomerTokenService {
    private readonly key: string;

    constructor(
        jwtSecret: string,
        private readonly ttlSeconds = DEFAULT_TTL_SECONDS,
        private readonly now: () => Date = () => new Date(),
    ) {
        this.key = createHmac('sha256', jwtSecret).update('visioncore-lite/chat-customer/v1').digest('hex');
    }

    issue(conversationId: string): { token: string; expiresAt: Date } {
        const token = jwt.sign({ typ: TOKEN_TYPE }, this.key, {
            subject: conversationId,
            audience: AUDIENCE,
            expiresIn: this.ttlSeconds,
            algorithm: 'HS256',
        });
        return { token, expiresAt: new Date(this.now().getTime() + this.ttlSeconds * 1000) };
    }

    verify(token: string): { conversationId: string; expiresAt?: Date | undefined } | null {
        try {
            const decoded = jwt.verify(token, this.key, { algorithms: ['HS256'], audience: AUDIENCE });
            if (typeof decoded === 'string') return null;
            const { sub, typ, exp } = decoded as jwt.JwtPayload & { typ?: unknown };
            if (typeof sub !== 'string' || typ !== TOKEN_TYPE) return null;
            return { conversationId: sub, ...(typeof exp === 'number' && { expiresAt: new Date(exp * 1000) }) };
        } catch {
            return null;
        }
    }
}
