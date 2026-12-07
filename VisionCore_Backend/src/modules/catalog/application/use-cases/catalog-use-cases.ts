import { NotFoundError } from '../../../../shared/domain/errors';
import { Role } from '../../../../shared/domain/role';
import { assertRole } from '../../../../shared/application/authorization';
import type { RequestContext } from '../../../../shared/application/request-context';
import type { UseCase } from '../../../../shared/application/use-case';
import type { Clock } from '../../../../shared/application/ports/clock';
import type { IdGenerator } from '../../../../shared/application/ports/id-generator';
import type { EventBus } from '../../../../shared/application/ports/event-bus';
import { CATALOG_CATEGORIES, CATEGORY_LABELS, type CatalogCategory } from '../../domain/catalog-category';
import { CatalogItem, normalizeTerm, type CatalogItemDetails } from '../../domain/catalog-item';
import type { CatalogItemRepository } from '../../domain/catalog-item.repository';
import { CatalogEventNames, type CatalogEventName } from '../../domain/catalog-events';
import {
    toCatalogItemView, toPublicCatalogItemView,
    type CatalogFacets, type CatalogItemView, type PublicCatalogView,
} from '../catalog.dto';

/** Un catálogo "ligero": la clínica publica decenas de artículos, no miles. */
const MAX_ITEMS = 300;

/**
 * Permisos: el catálogo es la fuente de los precios que la página pública
 * muestra a los clientes y que el personal cita por chat. Cambiar un precio o
 * publicar un artículo es una decisión comercial, igual que la configuración:
 * solo el ADMINISTRADOR lo modifica. Recepción y optometría lo consultan
 * (incluidos los artículos ocultos) para responder en mostrador o por chat.
 */
const assertCanEdit = (ctx: RequestContext) =>
    assertRole(ctx, [Role.ADMIN], 'Solo el administrador puede modificar el catálogo');

const announce = (events: EventBus, name: CatalogEventName, ctx: RequestContext, item: CatalogItem, now: Date) =>
    events.publish([{ name, occurredAt: now, actorId: ctx.actor.userId, payload: { item: { id: item.id, name: item.name, active: item.active } } }]);

const load = async (repo: CatalogItemRepository, id: string): Promise<CatalogItem> => {
    const item = await repo.findById(id);
    if (!item) throw new NotFoundError('Artículo no encontrado', 'CATALOG_ITEM_NOT_FOUND');
    return item;
};

const facetsOf = (items: readonly CatalogItem[]): CatalogFacets => {
    const counts = new Map<CatalogCategory, number>();
    const colors = new Map<string, string>();
    for (const item of items) {
        counts.set(item.category, (counts.get(item.category) ?? 0) + 1);
        for (const c of item.colors) if (!colors.has(normalizeTerm(c))) colors.set(normalizeTerm(c), c);
    }
    return {
        categories: CATALOG_CATEGORIES
            .filter(c => counts.has(c))
            .map(c => ({ value: c, label: CATEGORY_LABELS[c], count: counts.get(c) ?? 0 })),
        colors: [...colors.values()].sort((a, b) => a.localeCompare(b, 'es')),
    };
};

// ── Público ──────────────────────────────────────────────────────────────────

export interface PublicCatalogQuery {
    category?: CatalogCategory | undefined;
    color?: string | undefined;
    search?: string | undefined;
    /** En pesos. */
    maxPrice?: number | undefined;
}

/** Página pública: solo artículos ACTIVOS, con filtros sencillos. */
export class ListPublicCatalog implements UseCase<PublicCatalogQuery, PublicCatalogView> {
    constructor(private readonly deps: { items: CatalogItemRepository }) {}

    async execute(query: PublicCatalogQuery): Promise<PublicCatalogView> {
        const published = await this.deps.items.list({ includeInactive: false, limit: MAX_ITEMS });
        const visible = published.filter(i => i.active);
        const filtered = visible.filter(i =>
            (!query.category || i.category === query.category)
            && (!query.color?.trim() || i.hasColor(query.color))
            && (!query.search?.trim() || i.matches(query.search))
            && (query.maxPrice === undefined || i.price <= query.maxPrice));
        return { items: filtered.map(toPublicCatalogItemView), facets: facetsOf(visible) };
    }
}

// ── Personal ─────────────────────────────────────────────────────────────────

export class ListCatalogItems implements UseCase<{ ctx: RequestContext; search?: string | undefined }, CatalogItemView[]> {
    constructor(private readonly deps: { items: CatalogItemRepository }) {}

    async execute({ search }: { ctx: RequestContext; search?: string | undefined }): Promise<CatalogItemView[]> {
        const all = await this.deps.items.list({ includeInactive: true, limit: MAX_ITEMS });
        return all.filter(i => !search?.trim() || i.matches(search)).map(toCatalogItemView);
    }
}

export class GetCatalogItem implements UseCase<{ ctx: RequestContext; id: string }, CatalogItemView> {
    constructor(private readonly deps: { items: CatalogItemRepository }) {}

    async execute({ id }: { ctx: RequestContext; id: string }): Promise<CatalogItemView> {
        return toCatalogItemView(await load(this.deps.items, id));
    }
}

export type CreateCatalogItemInput = { ctx: RequestContext; name: string; category: string; price: number } & Omit<CatalogItemDetails, 'name' | 'category' | 'price'>;

export class CreateCatalogItem implements UseCase<CreateCatalogItemInput, CatalogItemView> {
    constructor(private readonly deps: { items: CatalogItemRepository; clock: Clock; ids: IdGenerator; events: EventBus }) {}

    async execute({ ctx, ...input }: CreateCatalogItemInput): Promise<CatalogItemView> {
        assertCanEdit(ctx);
        const now = this.deps.clock.now();
        const item = CatalogItem.create({ id: this.deps.ids.next(), ...input }, now);
        await this.deps.items.save(item);
        await announce(this.deps.events, CatalogEventNames.ItemCreated, ctx, item, now);
        return toCatalogItemView(item);
    }
}

export type UpdateCatalogItemInput = { ctx: RequestContext; id: string } & CatalogItemDetails;

/** Edita datos y/o activa o desactiva (desactivar = ocultar de la página pública). */
export class UpdateCatalogItem implements UseCase<UpdateCatalogItemInput, CatalogItemView> {
    constructor(private readonly deps: { items: CatalogItemRepository; clock: Clock; events: EventBus }) {}

    async execute({ ctx, id, ...changes }: UpdateCatalogItemInput): Promise<CatalogItemView> {
        assertCanEdit(ctx);
        const now = this.deps.clock.now();
        const item = await load(this.deps.items, id);
        if (item.update(changes, now)) {
            await this.deps.items.save(item);
            await announce(this.deps.events, CatalogEventNames.ItemUpdated, ctx, item, now);
        }
        return toCatalogItemView(item);
    }
}
