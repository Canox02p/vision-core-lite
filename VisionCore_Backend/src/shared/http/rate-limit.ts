import rateLimit from 'express-rate-limit';

/**
 * Límite de peticiones por IP con la respuesta de error estándar de la API.
 * Lo usan las rutas públicas (sin sesión): catálogo, horarios y solicitud de citas.
 */
export const ipLimiter = (windowMs: number, limit: number, error: string, code: string) => rateLimit({
    windowMs,
    limit,
    standardHeaders: true,
    legacyHeaders: false,
    message: { status: 'error', error, code },
});
