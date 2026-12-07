import { useCallback, useEffect, useMemo, useState } from 'react';
import { toApiError, isAbortError, type ApiError } from '@/modules/shared/domain/api-error';
import { applyFilter, EMPTY_FILTER, type CatalogFacets, type CatalogFilter, type CatalogItem, type PublicCatalogRepository } from '../domain/catalog';
import { defaultPublicCatalogRepository } from '../infrastructure/http-catalog.repository';

const NO_FACETS: CatalogFacets = { categories: [], colors: [] };

/** Catálogo público: se descarga una vez y se filtra en el navegador (son decenas de artículos). */
export function usePublicCatalog(repository: PublicCatalogRepository = defaultPublicCatalogRepository) {
  const [items, setItems] = useState<CatalogItem[]>([]);
  const [facets, setFacets] = useState<CatalogFacets>(NO_FACETS);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<ApiError | null>(null);
  const [filter, setFilter] = useState<CatalogFilter>(EMPTY_FILTER);
  const [version, setVersion] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    repository.list(controller.signal)
      .then(data => { setItems(data.items); setFacets(data.facets); setError(null); })
      .catch(err => { if (!isAbortError(err)) setError(toApiError(err)); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [repository, version]);

  const visible = useMemo(() => applyFilter(items, filter), [items, filter]);
  const reload = useCallback(() => setVersion(v => v + 1), []);

  return { items, visible, facets, loading, error, filter, setFilter, reload };
}
