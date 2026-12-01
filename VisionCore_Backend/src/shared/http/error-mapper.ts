import type { DomainErrorKind } from '../domain/errors';
import { DomainError } from '../domain/errors';

const STATUS_BY_KIND: Record<DomainErrorKind, number> = {
    VALIDATION: 400,
    UNAUTHENTICATED: 401,
    FORBIDDEN: 403,
    NOT_FOUND: 404,
    CONFLICT: 409,
    BUSINESS_RULE: 422,
    UNAVAILABLE: 503,
};

export interface MappedHttpError {
    status: number;
    body: { status: 'error'; error: string; code: string; errors?: string[]; details?: Record<string, unknown> };
}

/** Traduce un DomainError a respuesta HTTP. Devuelve null si no lo es. */
export const mapDomainError = (err: unknown): MappedHttpError | null => {
    if (!(err instanceof DomainError)) return null;
    const { errors, ...rest } = (err.details ?? {}) as { errors?: unknown } & Record<string, unknown>;
    return {
        status: STATUS_BY_KIND[err.kind],
        body: {
            status: 'error',
            error: err.message,
            code: err.code,
            ...(Array.isArray(errors) && { errors: errors.map(String) }),
            ...(Object.keys(rest).length > 0 && { details: rest }),
        },
    };
};
