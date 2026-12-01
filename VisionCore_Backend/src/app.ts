import express, { type Application } from 'express';
import cors from 'cors';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import type { AppEnv } from './config/env';
import type { AppModules } from './composition-root';
import { errorHandler } from './shared/http/error-handler';

/** Arma la aplicación Express con los módulos ya construidos. */
export function createApp(env: AppEnv, modules: AppModules): Application {
    const app = express();

    app.use(helmet());
    app.use(cors({
        origin: env.FRONTEND_URL.split(',').map(o => o.trim()).filter(Boolean),
        methods: ['GET', 'POST', 'PATCH', 'OPTIONS'],
    }));
    app.use(express.json({ limit: '100kb' }));

    app.get('/api/health', (_req, res) => {
        res.json({ status: 'success', data: { ok: true } });
    });

    // Datos públicos de la instalación (nombre que muestra el login).
    app.get('/api/clinic', (_req, res) => {
        res.json({ status: 'success', data: { name: env.CLINIC_NAME, odooEnabled: modules.odooEnabled } });
    });

    // Frena la fuerza bruta sobre el login.
    app.use('/api/auth/login', rateLimit({
        windowMs: 15 * 60 * 1000,
        limit: 20,
        standardHeaders: true,
        legacyHeaders: false,
        message: { status: 'error', error: 'Demasiados intentos. Espera unos minutos.', code: 'TOO_MANY_ATTEMPTS' },
    }));

    const { authenticate, routers } = modules;
    app.use('/api/auth', routers.auth);
    app.use('/api/patients', authenticate, routers.patients);
    app.use('/api/consultations', authenticate, routers.consultations);
    app.use('/api/appointments', authenticate, routers.appointments);

    app.use('/api', (_req, res) => {
        res.status(404).json({ status: 'error', error: 'Ruta no encontrada', code: 'ROUTE_NOT_FOUND' });
    });
    app.use(errorHandler);
    return app;
}
