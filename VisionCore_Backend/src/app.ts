import express, { type Application } from 'express';
import cors from 'cors';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import { frontendOrigins, type AppEnv } from './config/env';
import type { AppModules } from './composition-root';
import { errorHandler } from './shared/http/error-handler';
import { asyncHandler } from './shared/http/async-handler';

/** Arma la aplicación Express con los módulos ya construidos. */
export function createApp(env: AppEnv, modules: AppModules): Application {
    const app = express();

    app.use(helmet());
    app.use(cors({
        origin: frontendOrigins(env),
        methods: ['GET', 'POST', 'PUT', 'PATCH', 'OPTIONS'],
    }));
    app.use(express.json({ limit: '100kb' }));

    app.get('/api/health', (_req, res) => {
        res.json({ status: 'success', data: { ok: true, realtime: modules.realtime.hub.stats(), chat: modules.chat.hub.stats() } });
    });

    // Datos públicos de la instalación: nombre (acceso y página pública) y horario de atención.
    app.get('/api/clinic', asyncHandler(async (_req, res) => {
        const settings = await modules.clinicSettings.execute();
        res.json({
            status: 'success',
            data: {
                name: settings.name,
                odooEnabled: modules.odooEnabled,
                timezone: settings.timezone,
                defaultAppointmentMinutes: settings.defaultAppointmentMinutes,
                businessHours: settings.businessHours,
            },
        });
    }));

    // Frena la fuerza bruta sobre el login.
    app.use('/api/auth/login', rateLimit({
        windowMs: 15 * 60 * 1000,
        limit: 20,
        standardHeaders: true,
        legacyHeaders: false,
        message: { status: 'error', error: 'Demasiados intentos. Espera unos minutos.', code: 'TOO_MANY_ATTEMPTS' },
    }));

    const { authenticate, routers, publicRouters } = modules;
    // Página pública (sin sesión): catálogo, horarios libres y solicitud de citas.
    app.use('/api/public/catalog', publicRouters.catalog);
    app.use('/api/public', publicRouters.booking);
    app.use('/api/auth', routers.auth);
    app.use('/api/patients', authenticate, routers.patients);
    app.use('/api/consultations', authenticate, routers.consultations);
    app.use('/api/appointments', authenticate, routers.appointments);
    app.use('/api/settings', authenticate, routers.settings);
    app.use('/api/follow-ups', authenticate, routers.followUps);
    app.use('/api/dashboard', authenticate, routers.dashboard);
    app.use('/api/catalog', authenticate, routers.catalog);
    // El chat mezcla rutas públicas (cliente) y del personal: cada ruta trae su autenticación.
    app.use('/api/chat', routers.chat);

    app.use('/api', (_req, res) => {
        res.status(404).json({ status: 'error', error: 'Ruta no encontrada', code: 'ROUTE_NOT_FOUND' });
    });
    app.use(errorHandler);
    return app;
}
