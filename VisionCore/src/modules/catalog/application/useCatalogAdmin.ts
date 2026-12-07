import { useCallback, useEffect, useState } from 'react';
import { toApiError, type ActionResult, type ApiError } from '@/modules/shared/domain/api-error';
import type { CatalogItemAdmin, CatalogItemInput, StaffCatalogRepository } from '../domain/catalog';
import { defaultStaffCatalogRepository } from '../infrastructure/http-catalog.repository';

/** Lista completa del catálogo (incluidos los desactivados) y sus comandos. */
export function useCatalogAdmin(repository: StaffCatalogRepository = defaultStaffCatalogRepository) {
  const [items, setItems] = useState<CatalogItemAdmin[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<ApiError | null>(null);
  const [version, setVersion] = useState(0);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    repository.list()
      .then(list => { if (!cancelled) { setItems(list); setError(null); } })
      .catch(err => { if (!cancelled) setError(toApiError(err)); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [repository, version]);

  const replace = (saved: CatalogItemAdmin) =>
    setItems(list => (list.some(i => i.id === saved.id) ? list.map(i => (i.id === saved.id ? saved : i)) : [...list, saved]));

  const save = useCallback(async (input: CatalogItemInput, id?: string): Promise<ActionResult<CatalogItemAdmin>> => {
    try {
      const saved = id ? await repository.update(id, input) : await repository.create(input);
      replace(saved);
      return { ok: true, data: saved };
    } catch (err) {
      return { ok: false, error: toApiError(err) };
    }
  }, [repository]);

  const setActive = useCallback(async (id: string, active: boolean): Promise<ActionResult<CatalogItemAdmin>> => {
    try {
      const saved = await repository.update(id, { active });
      replace(saved);
      return { ok: true, data: saved };
    } catch (err) {
      return { ok: false, error: toApiError(err) };
    }
  }, [repository]);

  const reload = useCallback(() => setVersion(v => v + 1), []);
  return { items, loading, error, save, setActive, reload };
}
