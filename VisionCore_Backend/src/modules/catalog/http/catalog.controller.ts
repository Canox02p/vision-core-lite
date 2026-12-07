import type { Request, Response } from 'express';
import { parseOrThrow } from '../../../shared/http/validate';
import { toRequestContext, type AuthenticatedRequest } from '../../../shared/http/authenticated-request';
import type { CatalogCategory } from '../domain/catalog-category';
import type {
    CreateCatalogItem, GetCatalogItem, ListCatalogItems, ListPublicCatalog, UpdateCatalogItem,
} from '../application/use-cases/catalog-use-cases';
import {
    catalogIdParam, createCatalogItemSchema, publicCatalogQuery, staffCatalogQuery, updateCatalogItemSchema,
} from './catalog.schemas';

/** Página pública: solo lectura de lo publicado. */
export class PublicCatalogController {
    constructor(private readonly uc: { list: ListPublicCatalog }) {}

    list = async (req: Request, res: Response) => {
        const q = parseOrThrow(publicCatalogQuery, req.query);
        // El catálogo cambia poco: el navegador puede reutilizarlo un minuto.
        res.setHeader('Cache-Control', 'public, max-age=60');
        res.json({ status: 'success', data: await this.uc.list.execute({ ...q, category: q.category as CatalogCategory | undefined }) });
    };
}

/** Panel del personal: todos lo leen; solo el administrador escribe (regla en el caso de uso). */
export class StaffCatalogController {
    constructor(private readonly uc: { list: ListCatalogItems; get: GetCatalogItem; create: CreateCatalogItem; update: UpdateCatalogItem }) {}

    list = async (req: AuthenticatedRequest, res: Response) => {
        const { search } = parseOrThrow(staffCatalogQuery, req.query);
        res.json({ status: 'success', data: await this.uc.list.execute({ ctx: toRequestContext(req), search }) });
    };

    get = async (req: AuthenticatedRequest, res: Response) => {
        const { id } = parseOrThrow(catalogIdParam, req.params);
        res.json({ status: 'success', data: await this.uc.get.execute({ ctx: toRequestContext(req), id }) });
    };

    create = async (req: AuthenticatedRequest, res: Response) => {
        const ctx = toRequestContext(req);
        const body = parseOrThrow(createCatalogItemSchema, req.body);
        res.status(201).json({ status: 'success', data: await this.uc.create.execute({ ctx, ...body }) });
    };

    update = async (req: AuthenticatedRequest, res: Response) => {
        const ctx = toRequestContext(req);
        const { id } = parseOrThrow(catalogIdParam, req.params);
        const body = parseOrThrow(updateCatalogItemSchema, req.body);
        res.json({ status: 'success', data: await this.uc.update.execute({ ctx, id, ...body }) });
    };
}
