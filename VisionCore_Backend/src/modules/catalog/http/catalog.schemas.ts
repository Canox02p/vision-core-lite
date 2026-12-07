import { z } from 'zod';
import { CATALOG_CATEGORIES } from '../domain/catalog-category';

/*
 * Solo validan FORMA. Las reglas (longitudes, precio con dos decimales, colores
 * sin repetir, URL de imagen segura) viven en el dominio.
 */

/** Un parámetro vacío (`?color=`) significa "sin filtro"; uno repetido se toma el primero. */
const queryValue = (v: unknown): unknown => {
    if (Array.isArray(v)) return v[0];
    if (typeof v === 'string' && v.trim().length === 0) return undefined;
    return v;
};
const queryField = <T extends z.ZodType>(schema: T) => z.preprocess(queryValue, schema.optional()).optional();

const BODY = { error: 'El cuerpo de la petición debe ser un objeto JSON' };

const category = z.enum(CATALOG_CATEGORIES as [string, ...string[]], {
    error: `La categoría debe ser una de: ${CATALOG_CATEGORIES.join(', ')}`,
});

export const publicCatalogQuery = z.object({
    category: queryField(category),
    color: queryField(z.string().max(30, 'Color demasiado largo')),
    search: queryField(z.string().max(80, 'Búsqueda demasiado larga')),
    maxPrice: queryField(z.coerce.number({ error: 'El precio máximo debe ser un número' }).positive('El precio máximo debe ser mayor a cero')),
});

export const staffCatalogQuery = z.object({
    search: queryField(z.string().max(80, 'Búsqueda demasiado larga')),
});

const fields = {
    name: z.string({ error: 'El nombre es obligatorio' }),
    category,
    brand: z.string({ error: 'La marca debe ser texto' }).nullable().optional(),
    colors: z.array(z.string({ error: 'Cada color debe ser texto' }), { error: 'Los colores deben ser una lista' }).max(30, 'Demasiados colores').optional(),
    price: z.number({ error: 'El precio debe ser un número' }),
    description: z.string({ error: 'La descripción debe ser texto' }).nullable().optional(),
    imageUrl: z.string({ error: 'La imagen debe ser una URL' }).nullable().optional(),
    inStock: z.boolean({ error: '"En existencia" debe ser verdadero o falso' }).optional(),
    active: z.boolean({ error: '"Activo" debe ser verdadero o falso' }).optional(),
};

export const createCatalogItemSchema = z.object(fields, BODY);

export const updateCatalogItemSchema = z.object({
    ...fields,
    name: fields.name.optional(),
    category: category.optional(),
    price: fields.price.optional(),
}, BODY).refine(v => Object.values(v).some(x => x !== undefined), { error: 'Indica al menos un campo a modificar' });

export const catalogIdParam = z.object({ id: z.uuid('Identificador de artículo inválido') });
