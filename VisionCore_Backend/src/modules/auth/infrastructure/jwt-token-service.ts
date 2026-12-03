import jwt from 'jsonwebtoken';
import { isRole } from '../../../shared/domain/role';
import type { IssuedToken, TokenClaims, TokenService } from '../application/ports/token-service';

const DEFAULT_TTL_SECONDS = 9 * 60 * 60; // una jornada

export class JwtTokenService implements TokenService {
    constructor(
        private readonly secret: string,
        private readonly ttlSeconds = DEFAULT_TTL_SECONDS,
        private readonly now: () => Date = () => new Date(),
    ) {}

    issue(claims: TokenClaims): IssuedToken {
        const token = jwt.sign({ email: claims.email, role: claims.role }, this.secret, {
            subject: claims.userId,
            expiresIn: this.ttlSeconds,
            algorithm: 'HS256',
        });
        return { token, expiresAt: new Date(this.now().getTime() + this.ttlSeconds * 1000) };
    }

    verify(token: string): TokenClaims | null {
        try {
            const decoded = jwt.verify(token, this.secret, { algorithms: ['HS256'] });
            if (typeof decoded === 'string') return null;
            const { sub, email, role, exp } = decoded as jwt.JwtPayload & { email?: unknown; role?: unknown };
            if (typeof sub !== 'string' || typeof email !== 'string' || !isRole(role)) return null;
            return { userId: sub, email, role, ...(typeof exp === 'number' && { expiresAt: new Date(exp * 1000) }) };
        } catch {
            return null;
        }
    }
}
