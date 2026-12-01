import type { Role } from '../../../../shared/domain/role';

export interface TokenClaims {
    userId: string;
    email: string;
    role: Role;
}

export interface IssuedToken {
    token: string;
    expiresAt: Date;
}

export interface TokenService {
    issue(claims: TokenClaims): IssuedToken;
    /** Claims del token si es válido y vigente; null en cualquier otro caso. */
    verify(token: string): TokenClaims | null;
}
