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

export interface AppModules {
    prisma: PrismaClient;
    authenticate: RequestHandler;
    routers: {
        auth: Router;
        patients: Router;
        consultations: Router;
        appointments: Router;
    };
    odooEnabled: boolean;
}

/**
 * Raíz de composición: el ÚNICO lugar que conoce las implementaciones
 * concretas. Crea las dependencias compartidas y las inyecta en cada módulo.
 * Todos reciben la MISMA instancia del bus, así Odoo escucha a la agenda sin
 * que la agenda sepa que Odoo existe.
 */
export function buildModules(env: AppEnv): AppModules {
    const prisma = createPrismaClient(env.DATABASE_URL);
    const eventBus = new InMemoryEventBus();
    const clock = new SystemClock();
    const ids = new CryptoIdGenerator();

    const auth = buildAuthModule({ prisma, jwtSecret: env.JWT_SECRET });
    const patients = buildPatientsModule({ prisma, clock, ids });
    const consultations = buildConsultationsModule({ prisma, clock, ids });
    const appointments = buildAppointmentsModule({ prisma, eventBus, clock, ids });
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
        },
        odooEnabled: odoo.enabled,
    };
}
