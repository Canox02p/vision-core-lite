import type { CatalogCategory } from './catalog-category';
import type { CatalogItem } from './catalog-item';

export interface CatalogListCriteria {
    /** Incluye los artículos desactivados (solo el personal). */
    includeInactive: boolean;
    category?: CatalogCategory | undefined;
    limit: number;
}

export interface CatalogItemRepository {
    findById(id: string): Promise<CatalogItem | null>;
    /** Ordenados por categoría y nombre. */
    list(criteria: CatalogListCriteria): Promise<CatalogItem[]>;
    /** Inserta o actualiza (upsert por id). */
    save(item: CatalogItem): Promise<void>;
}
