import type { PrismaClient } from '@prisma/client';
import type { Clock } from '../../../shared/application/ports/clock';
import type { EventBus } from '../../../shared/application/ports/event-bus';
import { AppointmentEventNames, type AppointmentEvent } from '../../appointments/domain/appointment-events';
import { SyncAppointmentToOdoo } from './application/sync-appointment-to-odoo';
import { JsonRpcOdooClient, type OdooConnectionConfig } from './infrastructure/json-rpc-odoo-client';
import { PrismaSyncLinkRepository } from './infrastructure/prisma-sync-link.repository';
import { PrismaAppointmentSyncSource } from './infrastructure/prisma-appointment-sync-source';

export interface OdooModuleDeps {
    prisma: PrismaClient;
    eventBus: EventBus;
    clock: Clock;
    /** null = integración desactivada (ODOO_ENABLED=false). */
    config: OdooConnectionConfig | null;
}

/**
 * Suscribe la sincronización a los eventos de la agenda. El módulo de citas
 * no sabe que esto existe: si se desactiva Odoo, simplemente nadie escucha.
 */
export function buildOdooModule({ prisma, eventBus, clock, config }: OdooModuleDeps): { enabled: boolean } {
    if (!config) return { enabled: false };

    const sync = new SyncAppointmentToOdoo({
        odoo: new JsonRpcOdooClient(config),
        links: new PrismaSyncLinkRepository(prisma),
        source: new PrismaAppointmentSyncSource(prisma),
        clock,
    });
    for (const name of Object.values(AppointmentEventNames)) {
        eventBus.subscribe<AppointmentEvent>(name, sync.handle);
    }
    return { enabled: true };
}
