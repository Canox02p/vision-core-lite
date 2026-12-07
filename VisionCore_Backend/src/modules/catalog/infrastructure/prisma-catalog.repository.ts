import type { CatalogItem as CatalogRow, PrismaClient } from '@prisma/client';
import { CatalogItem } from '../domain/catalog-item';
import type { CatalogItemRepository, CatalogListCriteria } from '../domain/catalog-item.repository';

const toDomain = (row: CatalogRow): CatalogItem => CatalogItem.restore({
    id: row.id,
    name: row.name,
    category: row.category,
    brand: row.brand,
    colors: row.colors,
    priceCents: row.priceCents,
    description: row.description,
    imageUrl: row.imageUrl,
    inStock: row.inStock,
    active: row.active,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
});

export class PrismaCatalogRepository implements CatalogItemRepository {
    constructor(private readonly prisma: PrismaClient) {}

    async findById(id: string): Promise<CatalogItem | null> {
        const row = await this.prisma.catalogItem.findUnique({ where: { id } });
        return row ? toDomain(row) : null;
    }

    async list({ includeInactive, category, limit }: CatalogListCriteria): Promise<CatalogItem[]> {
        const rows = await this.prisma.catalogItem.findMany({
            where: {
                ...(!includeInactive && { active: true }),
                ...(category && { category }),
            },
            orderBy: [{ category: 'asc' }, { name: 'asc' }],
            take: limit,
        });
        return rows.map(toDomain);
    }

    async save(i: CatalogItem): Promise<void> {
        const data = {
            name: i.name,
            category: i.category,
            brand: i.brand,
            colors: i.colors,
            priceCents: i.priceCents,
            description: i.description,
            imageUrl: i.imageUrl,
            inStock: i.inStock,
            active: i.active,
            updatedAt: i.updatedAt,
        };
        await this.prisma.catalogItem.upsert({
            where: { id: i.id },
            update: data,
            create: { ...data, id: i.id, createdAt: i.createdAt },
        });
    }
}
