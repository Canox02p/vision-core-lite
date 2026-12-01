import type { ZodType } from 'zod';
import { ValidationError } from '../domain/errors';

/**
 * Valida/parsea con Zod y lanza ValidationError (→ 400) con la lista de
 * mensajes, manteniendo el formato de respuesta `errors: string[]` que el
 * frontend ya consume.
 */
export const parseOrThrow = <T>(schema: ZodType<T>, input: unknown): T => {
    const result = schema.safeParse(input);
    if (!result.success) {
        const errors = result.error.issues.map(i => i.message);
        throw new ValidationError(errors[0] ?? 'Datos inválidos', 'VALIDATION_ERROR', { errors });
    }
    return result.data;
};
