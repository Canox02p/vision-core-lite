import type { RequestHandler, Router } from 'express';
import type { PrismaClient } from '@prisma/client';
import type { AppEnv } from './config/env';
import { createPrismaClient } from './shared/infrastructure/prisma';
import { InMemoryEventBus } from './shared/infrastructure/in-memory-event-bus';
import { SystemClock } from './shared/infrastructure/system-clock';
import { CryptoIdGenerator } from './shared/infrastructure/crypto-id-generator';
import { buildAuthModule } from './modules/auth/auth.module';
import { buildPatientsModule } from './modules/patients/patients.module';
import { buildConsultationsModule } from './modules/consultations/consultations.module';
import { buildAppointmentsModule } from './modules/appointments/appointments.module';
import { buildOdooModule } from './modules/integrations/odoo/odoo.module';
import { buildSettingsModule } from './modules/settings/settings.module';
import { buildFollowUpsModule } from './modules/follow-ups/follow-ups.module';
import { buildDashboardModule } from './modules/dashboard/dashboard.module';
import type { GetClinicSettings } from './modules/settings/application/use-cases/settings-use-cases';
import { buildRealtimeModule } from './modules/realtime/realtime.module';
import { buildChatModule } from './modules/chat/chat.module';
import { buildCatalogModule } from './modules/catalog/catalog.module';

export interface AppModules {
    prisma: PrismaClient;
    authenticate: RequestHandler;
    routers: {
        auth: Router;
        patients: Router;
        consultations: Router;
        appointments: Router;
        settings: Router;
        followUps: Router;
        dashboard: Router;
        chat: Router;
        catalog: Router;
    };
    /** Rutas sin sesión (página pública), cada una con su límite por IP. */
    publicRouters: {
        catalog: Router;
        booking: Router;
    };
    clinicSettings: GetClinicSettings;
    realtime: ReturnType<typeof buildRealtimeModule>;
    chat: ReturnType<typeof buildChatModule>;
    odooEnabled: boolean;
}

/**
 * Raíz de composición: el ÚNICO lugar que conoce las implementaciones
 * concretas. Crea las dependencias compartidas y las inyecta en cada módulo.
 * Todos reciben la MISMA instancia del bus, así Odoo escucha a la agenda sin
 * que la agenda sepa que Odoo existe. Del mismo modo, `settings.calendar`
 * satisface los puertos de horario y zona horaria que define cada módulo.
 */
export function buildModules(env: AppEnv): AppModules {
    const prisma = createPrismaClient(env.DATABASE_URL);
    const eventBus = new InMemoryEventBus();
    const clock = new SystemClock();
    const ids = new CryptoIdGenerator();

    const settings = buildSettingsModule({ prisma, clock, eventBus, defaults: { name: env.CLINIC_NAME, timezone: env.CLINIC_TIMEZONE } });
    const auth = buildAuthModule({ prisma, jwtSecret: env.JWT_SECRET });
    const patients = buildPatientsModule({ prisma, clock, ids, eventBus, clinic: settings.calendar });
    const consultations = buildConsultationsModule({ prisma, clock, ids, eventBus });
    // La agenda pública usa el horario de Configuración y el registro de Pacientes por sus propios puertos.
    const appointments = buildAppointmentsModule({
        prisma, eventBus, clock, ids,
        openingHours: settings.calendar,
        bookingCalendar: settings.calendar,
        patientRegistry: patients.contactRegistry,
    });
    const catalog = buildCatalogModule({ prisma, clock, ids, eventBus });
    const followUps = buildFollowUpsModule({ prisma, clock, clinic: settings.calendar });
    const dashboard = buildDashboardModule({ prisma, clock, clinic: settings.calendar, followUps: followUps.counter });
    // Tiempo real: escucha el mismo bus que los demás módulos y valida sesiones
    // con el mismo servicio de tokens que el login.
    const realtime = buildRealtimeModule({
        prisma, eventBus, clock, ids,
        verifier: auth.tokens,
    });
    // Chat con clientes: página pública + bandeja del personal, con su propio namespace de Socket.IO.
    const chat = buildChatModule({
        prisma, eventBus, clock, ids,
        jwtSecret: env.JWT_SECRET,
        staffSessions: auth.tokens,
        authenticateStaff: auth.authenticate,
    });
    const odoo = buildOdooModule({
        prisma,
        eventBus,
        clock,
        config: env.ODOO_ENABLED
            ? { url: env.ODOO_URL, database: env.ODOO_DB, username: env.ODOO_USERNAME, apiKey: env.ODOO_API_KEY }
            : null,
    });

    return {
        prisma,
        authenticate: auth.authenticate,
        routers: {
            auth: auth.router,
            patients: patients.router,
            consultations: consultations.router,
            appointments: appointments.router,
            settings: settings.router,
            followUps: followUps.router,
            dashboard: dashboard.router,
            chat: chat.router,
            catalog: catalog.router,
        },
        publicRouters: {
            catalog: catalog.publicRouter,
            booking: appointments.publicRouter,
        },
        clinicSettings: settings.getSettings,
        realtime,
        chat,
        odooEnabled: odoo.enabled,
    };
}
