import { defaultHttpClient, publicHttpClient, type HttpClient } from '@/modules/shared/infrastructure/http-client';
import type {
  CatalogItemAdmin, CatalogItemInput, PublicCatalog, PublicCatalogRepository, StaffCatalogRepository,
} from '../domain/catalog';

/** Página pública: sin sesión. */
export class HttpPublicCatalogRepository implements PublicCatalogRepository {
  constructor(private readonly http: HttpClient = publicHttpClient) {}

  list(signal?: AbortSignal): Promise<PublicCatalog> {
    return this.http.get<PublicCatalog>('/public/catalog', { ...(signal && { signal }) });
  }
}

/** Panel del personal: con la sesión normal. */
export class HttpStaffCatalogRepository implements StaffCatalogRepository {
  constructor(private readonly http: HttpClient = defaultHttpClient) {}

  list(search?: string): Promise<CatalogItemAdmin[]> {
    return this.http.get<CatalogItemAdmin[]>('/catalog', { query: { search } });
  }

  create(input: CatalogItemInput): Promise<CatalogItemAdmin> {
    return this.http.post<CatalogItemAdmin>('/catalog', input);
  }

  update(id: string, input: Partial<CatalogItemInput>): Promise<CatalogItemAdmin> {
    return this.http.patch<CatalogItemAdmin>(`/catalog/${encodeURIComponent(id)}`, input);
  }
}

export const defaultPublicCatalogRepository: PublicCatalogRepository = new HttpPublicCatalogRepository();
export const defaultStaffCatalogRepository: StaffCatalogRepository = new HttpStaffCatalogRepository();
