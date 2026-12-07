import { CATEGORY_LABELS, type CatalogCategory } from '../domain/catalog-category';
import type { CatalogItem } from '../domain/catalog-item';

/** Lo que ve cualquier visitante de la página pública. */
export interface PublicCatalogItemView {
    id: string;
    name: string;
    category: CatalogCategory;
    categoryLabel: string;
    brand: string | null;
    colors: string[];
    /** Pesos mexicanos. */
    price: number;
    currency: 'MXN';
    description: string | null;
    imageUrl: string | null;
    /** false = bajo pedido. */
    inStock: boolean;
}

/** Vista del panel: agrega el estado de publicación y las fechas. */
export interface CatalogItemView extends PublicCatalogItemView {
    active: boolean;
    createdAt: string;
    updatedAt: string;
}

export interface CatalogFacets {
    categories: Array<{ value: CatalogCategory; label: string; count: number }>;
    colors: string[];
}

export interface PublicCatalogView {
    items: PublicCatalogItemView[];
    /** Filtros disponibles (sobre todo lo publicado, no solo lo filtrado). */
    facets: CatalogFacets;
}

export const toPublicCatalogItemView = (i: CatalogItem): PublicCatalogItemView => ({
    id: i.id,
    name: i.name,
    category: i.category,
    categoryLabel: CATEGORY_LABELS[i.category],
    brand: i.brand,
    colors: i.colors,
    price: i.price,
    currency: 'MXN',
    description: i.description,
    imageUrl: i.imageUrl,
    inStock: i.inStock,
});

export const toCatalogItemView = (i: CatalogItem): CatalogItemView => ({
    ...toPublicCatalogItemView(i),
    active: i.active,
    createdAt: i.createdAt.toISOString(),
    updatedAt: i.updatedAt.toISOString(),
});
