import type { NextFunction, Request, Response } from 'express';
import { mapDomainError } from './error-mapper';

/**
 * Manejador global de errores (va al final de app.ts). Los errores de dominio
 * son esperados y se traducen sin ensuciar el log; cualquier otro es un 500.
 */
export function errorHandler(err: unknown, _req: Request, res: Response, _next: NextFunction) {
    const mapped = mapDomainError(err);
    if (mapped) {
        if (mapped.status >= 500) console.error('[error]', err);
        return res.status(mapped.status).json(mapped.body);
    }

    // JSON mal formado en el body.
    if (err instanceof SyntaxError && 'body' in err) {
        return res.status(400).json({ status: 'error', error: 'El cuerpo de la petición no es JSON válido', code: 'INVALID_JSON' });
    }

    console.error('[error]', err);
    return res.status(500).json({ status: 'error', error: 'Error interno del servidor', code: 'INTERNAL_ERROR' });
}
