export type CatalogCategory = 'FRAME' | 'SUNGLASSES' | 'LENS' | 'CONTACT_LENS';

export const CATALOG_CATEGORIES: readonly CatalogCategory[] = ['FRAME', 'SUNGLASSES', 'LENS', 'CONTACT_LENS'];

export const CATEGORY_LABELS: Record<CatalogCategory, string> = {
  FRAME: 'Armazones',
  SUNGLASSES: 'Lentes de sol',
  LENS: 'Micas',
  CONTACT_LENS: 'Lentes de contacto',
};

/** Artículo tal como lo ve cualquier visitante. */
export interface CatalogItem {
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

/** Vista del panel: agrega el estado de publicación. */
export interface CatalogItemAdmin extends CatalogItem {
  active: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface CatalogFacets {
  categories: Array<{ value: CatalogCategory; label: string; count: number }>;
  colors: string[];
}

export interface PublicCatalog {
  items: CatalogItem[];
  facets: CatalogFacets;
}

export interface CatalogItemInput {
  name: string;
  category: CatalogCategory;
  brand: string | null;
  colors: string[];
  price: number;
  description: string | null;
  imageUrl: string | null;
  inStock: boolean;
  active: boolean;
}

export interface PublicCatalogRepository {
  list(signal?: AbortSignal): Promise<PublicCatalog>;
}

export interface StaffCatalogRepository {
  list(search?: string): Promise<CatalogItemAdmin[]>;
  create(input: CatalogItemInput): Promise<CatalogItemAdmin>;
  update(id: string, input: Partial<CatalogItemInput>): Promise<CatalogItemAdmin>;
}

/** Ilustración por defecto (propia, en /public/catalogo) cuando el artículo no tiene imagen. */
const DEFAULT_IMAGES: Record<CatalogCategory, string> = {
  FRAME: '/catalogo/generico-armazon.svg',
  SUNGLASSES: '/catalogo/generico-sol.svg',
  LENS: '/catalogo/generico-mica.svg',
  CONTACT_LENS: '/catalogo/generico-contacto.svg',
};

export const imageOf = (item: { imageUrl: string | null; category: CatalogCategory }): string =>
  item.imageUrl || DEFAULT_IMAGES[item.category];

export const defaultImageOf = (category: CatalogCategory): string => DEFAULT_IMAGES[category];

/** Ilustraciones propias incluidas en el sitio, para elegir sin subir archivos. */
export const BUILTIN_ILLUSTRATIONS: ReadonlyArray<{ path: string; label: string }> = [
  ['redondo-negro', 'Redondo negro'], ['redondo-carey', 'Redondo carey'], ['redondo-azul', 'Redondo azul'],
  ['aviador-dorado', 'Aviador dorado'], ['aviador-plateado', 'Aviador plateado'],
  ['cat-eye-rojo', 'Cat-eye rojo'], ['cat-eye-rosa', 'Cat-eye rosa'],
  ['rectangular-negro', 'Rectangular negro'], ['rectangular-azul', 'Rectangular azul'], ['rectangular-transparente', 'Rectangular transparente'],
  ['al-aire-plateado', 'Al aire plateado'], ['deportivo-negro', 'Deportivo negro'], ['deportivo-azul', 'Deportivo azul'],
  ['aviador-sol-dorado', 'Sol aviador'], ['cat-eye-sol-carey', 'Sol cat-eye'], ['redondo-sol-verde', 'Sol redondo'], ['deportivo-sol-negro', 'Sol deportivo'],
  ['mica-antirreflejante', 'Mica antirreflejante'], ['mica-luz-azul', 'Mica luz azul'], ['mica-fotocromatica', 'Mica fotocromática'],
  ['mica-progresiva', 'Mica progresiva'], ['lentes-contacto', 'Lentes de contacto'], ['lentes-contacto-color', 'Contacto de color'],
].map(([file, label]) => ({ path: `/catalogo/${file}.svg`, label: label! }));

const money = new Intl.NumberFormat('es-MX', { style: 'currency', currency: 'MXN', maximumFractionDigits: 2, minimumFractionDigits: 0 });

/** 1290 → "$1,290"; 650.5 → "$650.50". */
export const formatPrice = (price: number): string => {
  const text = money.format(price);
  return Number.isInteger(price) ? text.replace(/\.00$/, '') : text;
};

/** "Café" ≈ "cafe": comparación sin acentos ni mayúsculas. */
export const normalizeTerm = (s: string): string =>
  s.trim().toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');

/** Muestra de color para los nombres más comunes (cualquier otro se ve gris). */
const SWATCHES: Record<string, string> = {
  negro: '#1f2430', blanco: '#f8fafc', gris: '#64748b', plateado: 'linear-gradient(135deg,#e5e9ee,#8b95a3)',
  dorado: 'linear-gradient(135deg,#f3d98d,#a87a22)', carey: 'radial-gradient(circle at 30% 30%,#c98a45 0 18%,#5a2f12 30% 55%,#a9662a 70%)',
  azul: '#1e4fb8', 'azul marino': '#1e2a5a', rojo: '#a8242c', rosa: '#cf6b93', verde: '#2f6b4f', cafe: '#6b4423',
  miel: '#b98236', transparente: 'linear-gradient(135deg,#ffffff,#cbd5e1)', morado: '#6d28d9', naranja: '#ea580c',
};

export const swatchOf = (color: string): string => SWATCHES[normalizeTerm(color)] ?? '#94a3b8';

export interface CatalogFilter {
  category: CatalogCategory | null;
  color: string | null;
  search: string;
}

export const EMPTY_FILTER: CatalogFilter = { category: null, color: null, search: '' };

/** Filtro local (el catálogo es ligero: se descarga completo una vez). */
export const applyFilter = (items: readonly CatalogItem[], f: CatalogFilter): CatalogItem[] => {
  const color = f.color ? normalizeTerm(f.color) : null;
  const words = normalizeTerm(f.search).split(/\s+/).filter(Boolean);
  return items.filter(i =>
    (!f.category || i.category === f.category)
    && (!color || i.colors.some(c => normalizeTerm(c).includes(color)))
    && (words.length === 0 || words.every(w => normalizeTerm([i.name, i.brand ?? '', i.description ?? '', ...i.colors].join(' ')).includes(w))));
};
