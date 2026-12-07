import { ValidationError } from '../../../shared/domain/errors';
import { isCatalogCategory, type CatalogCategory } from './catalog-category';

export const MAX_COLORS = 12;
export const MAX_PRICE = 500_000;

export interface CatalogItemProps {
    id: string;
    name: string;
    category: CatalogCategory;
    brand: string | null;
    colors: string[];
    /** Centavos de peso mexicano. */
    priceCents: number;
    description: string | null;
    imageUrl: string | null;
    /** En existencia; false = bajo pedido. */
    inStock: boolean;
    /** Publicado en la página pública. */
    active: boolean;
    createdAt: Date;
    updatedAt: Date;
}

export interface CatalogItemDetails {
    name?: string | undefined;
    category?: string | undefined;
    brand?: string | null | undefined;
    colors?: readonly string[] | undefined;
    /** En pesos, con hasta dos decimales. */
    price?: number | undefined;
    description?: string | null | undefined;
    imageUrl?: string | null | undefined;
    inStock?: boolean | undefined;
    active?: boolean | undefined;
}

const collapse = (s: string) => s.trim().replace(/\s+/g, ' ');

/** Comparación sin acentos ni mayúsculas ("Café" = "cafe"). */
export const normalizeTerm = (s: string): string =>
    collapse(s).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');

const optionalText = (value: string | null | undefined, max: number, field: string): string | null => {
    if (value === undefined || value === null) return null;
    const t = collapse(value);
    if (t.length === 0) return null;
    if (t.length > max) throw new ValidationError(`El campo "${field}" no puede exceder ${max} caracteres`, 'CATALOG_TEXT_TOO_LONG', { field });
    return t;
};

const validName = (name: string): string => {
    const t = collapse(name);
    if (t.length < 2 || t.length > 80) throw new ValidationError('El nombre debe tener entre 2 y 80 caracteres', 'CATALOG_NAME_INVALID');
    return t;
};

const validCategory = (category: string): CatalogCategory => {
    if (!isCatalogCategory(category)) throw new ValidationError('La categoría no es válida', 'CATALOG_CATEGORY_INVALID');
    return category;
};

/** "  negro mate " → "Negro mate"; sin repetidos (sin importar acentos ni mayúsculas). */
const validColors = (colors: readonly string[]): string[] => {
    const seen = new Set<string>();
    const result: string[] = [];
    for (const raw of colors) {
        const t = collapse(raw);
        if (t.length === 0) continue;
        if (t.length > 30) throw new ValidationError('Cada color puede tener hasta 30 caracteres', 'CATALOG_COLOR_INVALID');
        const key = normalizeTerm(t);
        if (seen.has(key)) continue;
        seen.add(key);
        result.push(t.charAt(0).toUpperCase() + t.slice(1));
    }
    if (result.length > MAX_COLORS) throw new ValidationError(`Un artículo puede tener hasta ${MAX_COLORS} colores`, 'CATALOG_COLOR_INVALID');
    return result;
};

const toCents = (price: number): number => {
    if (!Number.isFinite(price) || price < 0 || price > MAX_PRICE) {
        throw new ValidationError(`El precio debe estar entre $0 y $${MAX_PRICE.toLocaleString('es-MX')}`, 'CATALOG_PRICE_INVALID');
    }
    const cents = Math.round(price * 100);
    if (Math.abs(price * 100 - cents) > 1e-6) throw new ValidationError('El precio admite hasta dos decimales', 'CATALOG_PRICE_INVALID');
    return cents;
};

/**
 * Imagen por URL absoluta (http/https) o por ruta del propio sitio
 * (`/catalogo/aviador-dorado.svg`). Nada de `javascript:`, `data:` ni `..`.
 */
const validImageUrl = (url: string | null | undefined): string | null => {
    const t = url?.trim();
    if (!t) return null;
    const absolute = /^https?:\/\/[^\s"'<>]+$/i.test(t);
    const sitePath = /^\/[\w\-./]+$/.test(t) && !t.includes('..') && !t.startsWith('//');
    if (t.length > 500 || (!absolute && !sitePath)) {
        throw new ValidationError('La imagen debe ser una URL https://… o una ruta del sitio como /catalogo/foto.svg', 'CATALOG_IMAGE_INVALID');
    }
    return t;
};

/**
 * Artículo del catálogo (armazón, lentes de sol, mica o lentes de contacto).
 * No se borra: se desactiva para ocultarlo de la página pública.
 */
export class CatalogItem {
    private constructor(private props: CatalogItemProps) {}

    static create(input: { id: string; name: string; category: string; price: number } & CatalogItemDetails, now: Date): CatalogItem {
        return new CatalogItem({
            id: input.id,
            name: validName(input.name),
            category: validCategory(input.category),
            brand: optionalText(input.brand, 60, 'marca'),
            colors: validColors(input.colors ?? []),
            priceCents: toCents(input.price),
            description: optionalText(input.description, 1000, 'descripción'),
            imageUrl: validImageUrl(input.imageUrl),
            inStock: input.inStock ?? true,
            active: input.active ?? true,
            createdAt: now,
            updatedAt: now,
        });
    }

    static restore(props: CatalogItemProps): CatalogItem {
        return new CatalogItem({ ...props, colors: [...props.colors] });
    }

    get id(): string { return this.props.id; }
    get name(): string { return this.props.name; }
    get category(): CatalogCategory { return this.props.category; }
    get brand(): string | null { return this.props.brand; }
    get colors(): string[] { return [...this.props.colors]; }
    get priceCents(): number { return this.props.priceCents; }
    get price(): number { return this.props.priceCents / 100; }
    get description(): string | null { return this.props.description; }
    get imageUrl(): string | null { return this.props.imageUrl; }
    get inStock(): boolean { return this.props.inStock; }
    get active(): boolean { return this.props.active; }
    get createdAt(): Date { return this.props.createdAt; }
    get updatedAt(): Date { return this.props.updatedAt; }

    /** Aplica los cambios indicados. Devuelve true si algo cambió. */
    update(changes: CatalogItemDetails, now: Date): boolean {
        const next: CatalogItemProps = {
            ...this.props,
            ...(changes.name !== undefined && { name: validName(changes.name) }),
            ...(changes.category !== undefined && { category: validCategory(changes.category) }),
            ...(changes.brand !== undefined && { brand: optionalText(changes.brand, 60, 'marca') }),
            ...(changes.colors !== undefined && { colors: validColors(changes.colors) }),
            ...(changes.price !== undefined && { priceCents: toCents(changes.price) }),
            ...(changes.description !== undefined && { description: optionalText(changes.description, 1000, 'descripción') }),
            ...(changes.imageUrl !== undefined && { imageUrl: validImageUrl(changes.imageUrl) }),
            ...(changes.inStock !== undefined && { inStock: changes.inStock }),
            ...(changes.active !== undefined && { active: changes.active }),
        };
        const p = this.props;
        const changed = next.name !== p.name || next.category !== p.category || next.brand !== p.brand
            || next.colors.join('\u0000') !== p.colors.join('\u0000') || next.priceCents !== p.priceCents
            || next.description !== p.description || next.imageUrl !== p.imageUrl
            || next.inStock !== p.inStock || next.active !== p.active;
        if (changed) this.props = { ...next, updatedAt: now };
        return changed;
    }

    /** ¿Se ofrece en este color? (sin acentos ni mayúsculas, admite coincidencia parcial: "azul" ↔ "Azul marino"). */
    hasColor(color: string): boolean {
        const wanted = normalizeTerm(color);
        return wanted.length > 0 && this.props.colors.some(c => normalizeTerm(c).includes(wanted));
    }

    /** Búsqueda libre por nombre, marca, descripción o color. */
    matches(term: string): boolean {
        const wanted = normalizeTerm(term);
        if (!wanted) return true;
        const haystack = normalizeTerm([this.props.name, this.props.brand ?? '', this.props.description ?? '', ...this.props.colors].join(' '));
        return wanted.split(' ').every(word => haystack.includes(word));
    }
}
