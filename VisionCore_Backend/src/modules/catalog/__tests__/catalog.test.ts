import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { ForbiddenError, NotFoundError, ValidationError } from '../../../shared/domain/errors';
import type { DomainEvent } from '../../../shared/domain/domain-event';
import type { EventBus } from '../../../shared/application/ports/event-bus';
import type { RequestContext } from '../../../shared/application/request-context';
import type { Role } from '../../../shared/domain/role';
import { CatalogItem } from '../domain/catalog-item';
import type { CatalogItemRepository, CatalogListCriteria } from '../domain/catalog-item.repository';
import { CatalogEventNames } from '../domain/catalog-events';
import {
    CreateCatalogItem, ListCatalogItems, ListPublicCatalog, UpdateCatalogItem,
} from '../application/use-cases/catalog-use-cases';

const NOW = new Date('2026-12-07T16:00:00.000Z');
const ctx = (role: Role): RequestContext => ({ actor: { userId: `u-${role}`, email: `${role}@demo.test`, role } });

class InMemoryCatalog implements CatalogItemRepository {
    readonly rows = new Map<string, CatalogItem>();
    readonly saves: string[] = [];
    async findById(id: string) { return this.rows.get(id) ?? null; }
    async list({ includeInactive, category, limit }: CatalogListCriteria) {
        return [...this.rows.values()]
            .filter(i => (includeInactive || i.active) && (!category || i.category === category))
            .sort((a, b) => a.name.localeCompare(b.name))
            .slice(0, limit);
    }
    async save(i: CatalogItem) { this.saves.push(i.id); this.rows.set(i.id, i); }
}

class SpyBus implements EventBus {
    readonly published: DomainEvent[] = [];
    async publish(events: readonly DomainEvent[]) { this.published.push(...events); }
    subscribe() {}
}

const harness = () => {
    const items = new InMemoryCatalog();
    const events = new SpyBus();
    const clock = { now: () => NOW };
    let n = 0;
    const ids = { next: () => `item-${++n}` };
    const add = (o: Partial<Parameters<typeof CatalogItem.create>[0]> & { name: string }) => {
        const item = CatalogItem.create({ id: `seed-${items.rows.size + 1}`, category: 'FRAME', price: 1000, ...o }, NOW);
        items.rows.set(item.id, item);
        return item;
    };
    return {
        items, events, add,
        publicList: new ListPublicCatalog({ items }),
        staffList: new ListCatalogItems({ items }),
        create: new CreateCatalogItem({ items, clock, ids, events }),
        update: new UpdateCatalogItem({ items, clock, events }),
    };
};

describe('CatalogItem (dominio)', () => {
    it('normaliza nombre y colores (sin repetidos) y guarda el precio en centavos', () => {
        const item = CatalogItem.create({ id: 'x', name: '  Piloto   Clásico ', category: 'FRAME', price: 1590.5, colors: [' dorado ', 'Dorado', 'plateado', ''] }, NOW);
        assert.equal(item.name, 'Piloto Clásico');
        assert.deepEqual(item.colors, ['Dorado', 'Plateado']);
        assert.equal(item.priceCents, 159050);
        assert.equal(item.price, 1590.5);
        assert.equal(item.active, true);
        assert.equal(item.inStock, true);
    });

    it('rechaza precio inválido, categoría desconocida, nombre corto y URLs de imagen peligrosas', () => {
        const base = { id: 'x', name: 'Aria', category: 'FRAME', price: 100 };
        assert.throws(() => CatalogItem.create({ ...base, price: -1 }, NOW), ValidationError);
        assert.throws(() => CatalogItem.create({ ...base, price: 10.555 }, NOW), ValidationError);
        assert.throws(() => CatalogItem.create({ ...base, category: 'ZAPATOS' }, NOW), ValidationError);
        assert.throws(() => CatalogItem.create({ ...base, name: 'A' }, NOW), ValidationError);
        for (const imageUrl of ['javascript:alert(1)', 'data:image/svg+xml;base64,AAA', '/catalogo/../secreto', '//evil.test/x.png']) {
            assert.throws(() => CatalogItem.create({ ...base, imageUrl }, NOW), ValidationError, imageUrl);
        }
        assert.equal(CatalogItem.create({ ...base, imageUrl: '/catalogo/aviador-dorado.svg' }, NOW).imageUrl, '/catalogo/aviador-dorado.svg');
        assert.equal(CatalogItem.create({ ...base, imageUrl: 'https://cdn.ejemplo.test/a.png' }, NOW).imageUrl, 'https://cdn.ejemplo.test/a.png');
    });

    it('busca colores y texto sin acentos ni mayúsculas', () => {
        const item = CatalogItem.create({ id: 'x', name: 'Gala Cat-Eye', category: 'FRAME', price: 1450, colors: ['Café', 'Azul marino'], brand: 'Lumen' }, NOW);
        assert.equal(item.hasColor('cafe'), true);
        assert.equal(item.hasColor('AZUL'), true);
        assert.equal(item.hasColor('rojo'), false);
        assert.equal(item.matches('gala lumen'), true);
        assert.equal(item.matches('aviador'), false);
    });

    it('update solo cuenta como cambio si algo cambió de verdad', () => {
        const item = CatalogItem.create({ id: 'x', name: 'Aria', category: 'FRAME', price: 100, colors: ['Negro'] }, NOW);
        assert.equal(item.update({ name: 'Aria', colors: ['negro'], price: 100 }, NOW), false);
        assert.equal(item.update({ active: false }, NOW), true);
        assert.equal(item.active, false);
    });
});

describe('ListPublicCatalog', () => {
    it('solo muestra artículos activos y filtra por categoría, color, texto y precio', async () => {
        const h = harness();
        h.add({ name: 'Aria Redondo', colors: ['Negro', 'Carey'], price: 1290 });
        h.add({ name: 'Piloto Clásico', colors: ['Dorado'], price: 1590 });
        h.add({ name: 'Piloto Sol', category: 'SUNGLASSES', colors: ['Dorado'], price: 1890 });
        h.add({ name: 'Oculto', colors: ['Negro'], active: false });

        const all = await h.publicList.execute({});
        assert.deepEqual(all.items.map(i => i.name), ['Aria Redondo', 'Piloto Clásico', 'Piloto Sol']);
        assert.equal('active' in all.items[0]!, false, 'la vista pública no expone el estado interno');
        assert.deepEqual(all.facets.categories.map(c => [c.value, c.count]), [['FRAME', 2], ['SUNGLASSES', 1]]);
        assert.deepEqual(all.facets.colors, ['Carey', 'Dorado', 'Negro']);

        assert.deepEqual((await h.publicList.execute({ category: 'SUNGLASSES' })).items.map(i => i.name), ['Piloto Sol']);
        assert.deepEqual((await h.publicList.execute({ color: 'dorado' })).items.map(i => i.name), ['Piloto Clásico', 'Piloto Sol']);
        assert.deepEqual((await h.publicList.execute({ search: 'piloto', maxPrice: 1600 })).items.map(i => i.name), ['Piloto Clásico']);
        assert.equal((await h.publicList.execute({ color: 'negro' })).items.length, 1, 'el desactivado no aparece aunque coincida');
    });
});

describe('Permisos del catálogo (personal)', () => {
    it('el administrador crea y publica el evento; recepción y optometría no pueden escribir', async () => {
        const h = harness();
        const view = await h.create.execute({ ctx: ctx('ADMIN'), name: 'Deportivo Pro', category: 'FRAME', price: 1190, colors: ['Negro', 'Azul'] });
        assert.equal(view.price, 1190);
        assert.equal(view.currency, 'MXN');
        assert.equal(view.categoryLabel, 'Armazones');
        assert.deepEqual(h.events.published.map(e => e.name), [CatalogEventNames.ItemCreated]);

        for (const role of ['RECEPTIONIST', 'OPTOMETRIST'] as const) {
            await assert.rejects(h.create.execute({ ctx: ctx(role), name: 'X Y', category: 'FRAME', price: 1 }), ForbiddenError);
            await assert.rejects(h.update.execute({ ctx: ctx(role), id: view.id, active: false }), ForbiddenError);
        }
        assert.equal(h.items.saves.length, 1);
    });

    it('todo el personal consulta la lista completa, incluidos los desactivados', async () => {
        const h = harness();
        h.add({ name: 'Visible' });
        h.add({ name: 'Oculto', active: false });
        const list = await h.staffList.execute({ ctx: ctx('RECEPTIONIST') });
        assert.deepEqual(list.map(i => [i.name, i.active]), [['Oculto', false], ['Visible', true]]);
    });

    it('desactivar oculta el artículo de la página pública; sin cambios no guarda ni publica', async () => {
        const h = harness();
        const item = h.add({ name: 'Aria Redondo' });
        await h.update.execute({ ctx: ctx('ADMIN'), id: item.id, active: false });
        assert.equal((await h.publicList.execute({})).items.length, 0);
        assert.deepEqual(h.events.published.map(e => e.name), [CatalogEventNames.ItemUpdated]);

        await h.update.execute({ ctx: ctx('ADMIN'), id: item.id, active: false });
        assert.equal(h.events.published.length, 1, 'repetir el mismo cambio no publica de nuevo');
        await assert.rejects(h.update.execute({ ctx: ctx('ADMIN'), id: 'no-existe', active: true }), NotFoundError);
    });
});
