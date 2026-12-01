/**
 * Errores de dominio/aplicación. No conocen HTTP: la capa http los traduce a
 * códigos de estado en `shared/http/error-mapper.ts`. Así los casos de uso se
 * pueden reutilizar desde cualquier entrega (HTTP, CLI, jobs, tests).
 */
export type DomainErrorKind =
    | 'VALIDATION'     // datos de entrada inválidos            → 400
    | 'UNAUTHENTICATED'// credenciales inválidas / sin sesión   → 401
    | 'NOT_FOUND'      // el recurso no existe                  → 404
    | 'FORBIDDEN'      // el actor no puede hacer esto          → 403
    | 'CONFLICT'       // choca con el estado actual (traslape) → 409
    | 'BUSINESS_RULE'  // regla de negocio incumplida           → 422
    | 'UNAVAILABLE';   // dependencia externa caída (ERP, etc.) → 503

export abstract class DomainError extends Error {
    abstract readonly kind: DomainErrorKind;

    constructor(
        message: string,
        /** Código estable para que el frontend reaccione sin parsear el texto. */
        public readonly code: string,
        public readonly details?: Record<string, unknown>,
    ) {
        super(message);
        this.name = new.target.name;
    }
}

export class ValidationError extends DomainError {
    readonly kind = 'VALIDATION' as const;
    constructor(message: string, code = 'VALIDATION_ERROR', details?: Record<string, unknown>) {
        super(message, code, details);
    }
}

export class UnauthenticatedError extends DomainError {
    readonly kind = 'UNAUTHENTICATED' as const;
    constructor(message: string, code = 'UNAUTHENTICATED', details?: Record<string, unknown>) {
        super(message, code, details);
    }
}

export class NotFoundError extends DomainError {
    readonly kind = 'NOT_FOUND' as const;
    constructor(message: string, code = 'NOT_FOUND', details?: Record<string, unknown>) {
        super(message, code, details);
    }
}

export class ForbiddenError extends DomainError {
    readonly kind = 'FORBIDDEN' as const;
    constructor(message: string, code = 'FORBIDDEN', details?: Record<string, unknown>) {
        super(message, code, details);
    }
}

export class ConflictError extends DomainError {
    readonly kind = 'CONFLICT' as const;
    constructor(message: string, code = 'CONFLICT', details?: Record<string, unknown>) {
        super(message, code, details);
    }
}

export class BusinessRuleError extends DomainError {
    readonly kind = 'BUSINESS_RULE' as const;
    constructor(message: string, code = 'BUSINESS_RULE', details?: Record<string, unknown>) {
        super(message, code, details);
    }
}

export class ServiceUnavailableError extends DomainError {
    readonly kind = 'UNAVAILABLE' as const;
    constructor(message: string, code = 'SERVICE_UNAVAILABLE', details?: Record<string, unknown>) {
        super(message, code, details);
    }
}
