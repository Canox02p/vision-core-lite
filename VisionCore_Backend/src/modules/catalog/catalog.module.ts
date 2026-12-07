import type { Router } from 'express';
import type { PrismaClient } from '@prisma/client';
import type { Clock } from '../../shared/application/ports/clock';
import type { EventBus } from '../../shared/application/ports/event-bus';
import type { IdGenerator } from '../../shared/application/ports/id-generator';
import {
    CreateCatalogItem, GetCatalogItem, ListCatalogItems, ListPublicCatalog, UpdateCatalogItem,
} from './application/use-cases/catalog-use-cases';
import { PrismaCatalogRepository } from './infrastructure/prisma-catalog.repository';
import { PublicCatalogController, StaffCatalogController } from './http/catalog.controller';
import { createPublicCatalogRouter, createStaffCatalogRouter } from './http/catalog.routes';

export interface CatalogModuleDeps {
    prisma: PrismaClient;
    clock: Clock;
    ids: IdGenerator;
    eventBus: EventBus;
}

export function buildCatalogModule(deps: CatalogModuleDeps): { router: Router; publicRouter: Router } {
    const items = new PrismaCatalogRepository(deps.prisma);
    const publicCatalog = new ListPublicCatalog({ items });
    const staff = new StaffCatalogController({
        list: new ListCatalogItems({ items }),
        get: new GetCatalogItem({ items }),
        create: new CreateCatalogItem({ items, clock: deps.clock, ids: deps.ids, events: deps.eventBus }),
        update: new UpdateCatalogItem({ items, clock: deps.clock, events: deps.eventBus }),
    });
    return {
        router: createStaffCatalogRouter(staff),
        publicRouter: createPublicCatalogRouter(new PublicCatalogController({ list: publicCatalog })),
    };
}
