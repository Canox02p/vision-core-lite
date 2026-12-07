export const CatalogCategory = {
    FRAME: 'FRAME',
    SUNGLASSES: 'SUNGLASSES',
    LENS: 'LENS',
    CONTACT_LENS: 'CONTACT_LENS',
} as const;

export type CatalogCategory = typeof CatalogCategory[keyof typeof CatalogCategory];

export const CATALOG_CATEGORIES: readonly CatalogCategory[] = Object.values(CatalogCategory);

/** Etiquetas para la página pública y el panel. */
export const CATEGORY_LABELS: Record<CatalogCategory, string> = {
    FRAME: 'Armazones',
    SUNGLASSES: 'Lentes de sol',
    LENS: 'Micas',
    CONTACT_LENS: 'Lentes de contacto',
};

export const isCatalogCategory = (v: unknown): v is CatalogCategory =>
    typeof v === 'string' && (CATALOG_CATEGORIES as readonly string[]).includes(v);
