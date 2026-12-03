import { z } from 'zod';
import { isValidTimeZone } from '../shared/domain/zoned-time';

/**
 * Configuración validada al arrancar. Si falta algo obligatorio la app se
 * niega a iniciar con un mensaje claro, en vez de fallar a medio request.
 */
const EnvSchema = z.object({
    DATABASE_URL: z.string().min(1, 'DATABASE_URL es obligatoria'),
    JWT_SECRET: z.string().min(16, 'JWT_SECRET debe tener al menos 16 caracteres'),
    PORT: z.coerce.number().int().positive().default(4000),
    FRONTEND_URL: z.string().default('http://localhost:3000'),
    CLINIC_NAME: z.string().trim().min(1).default('Óptica Demo'),
    CLINIC_TIMEZONE: z.string().default('America/Mexico_City').refine(isValidTimeZone, 'CLINIC_TIMEZONE no es una zona horaria IANA válida'),
    ODOO_ENABLED: z.enum(['true', 'false']).default('false').transform(v => v === 'true'),
    ODOO_URL: z.string().default(''),
    ODOO_DB: z.string().default(''),
    ODOO_USERNAME: z.string().default(''),
    ODOO_API_KEY: z.string().default(''),
});

export type AppEnv = z.infer<typeof EnvSchema>;

/** Orígenes del frontend permitidos (CORS y Socket.IO). */
export const frontendOrigins = (env: AppEnv): string[] => env.FRONTEND_URL.split(',').map(o => o.trim()).filter(Boolean);

export const loadEnv = (source: NodeJS.ProcessEnv = process.env): AppEnv => {
    const result = EnvSchema.safeParse(source);
    if (!result.success) {
        const detail = result.error.issues.map(i => `  - ${i.path.join('.')}: ${i.message}`).join('\n');
        throw new Error(`Configuración inválida (revisa tu .env):\n${detail}`);
    }
    return result.data;
};
