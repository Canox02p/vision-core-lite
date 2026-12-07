import { Glasses, RotateCcw, Search } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Skeleton } from '@/components/common/Skeleton';
import { describeApiError } from '@/modules/shared/domain/api-error';
import { EMPTY_FILTER, normalizeTerm, swatchOf, type CatalogItem } from '../domain/catalog';
import { usePublicCatalog } from '../application/usePublicCatalog';
import { CatalogCard } from './CatalogCard';

const chip = (active: boolean) => cn(
  'px-3.5 py-2 rounded-xl text-sm font-semibold whitespace-nowrap transition-colors border',
  active
    ? 'bg-primary text-white border-primary shadow-lg shadow-primary/20'
    : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:border-primary/50 hover:text-primary',
);

/** Catálogo público con filtros sencillos: categoría, color y búsqueda. */
export function CatalogBrowser({ onAsk, onBook }: { onAsk?: (item: CatalogItem) => void; onBook?: (item: CatalogItem) => void }) {
  const { items, visible, facets, loading, error, filter, setFilter, reload } = usePublicCatalog();
  const filtered = filter.category !== null || filter.color !== null || filter.search.trim() !== '';

  return (
    <div className="space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-center gap-3">
        <div className="flex gap-2 overflow-x-auto pb-1 -mx-1 px-1" role="group" aria-label="Categoría">
          <button type="button" className={chip(filter.category === null)} aria-pressed={filter.category === null}
            onClick={() => setFilter(f => ({ ...f, category: null }))}>
            Todo <span className="opacity-70 font-normal">· {items.length}</span>
          </button>
          {facets.categories.map(c => (
            <button key={c.value} type="button" className={chip(filter.category === c.value)} aria-pressed={filter.category === c.value}
              onClick={() => setFilter(f => ({ ...f, category: f.category === c.value ? null : c.value }))}>
              {c.label} <span className="opacity-70 font-normal">· {c.count}</span>
            </button>
          ))}
        </div>
        <label className="relative block lg:ml-auto lg:w-72">
          <span className="sr-only">Buscar en el catálogo</span>
          <Search size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" aria-hidden="true" />
          <input type="search" value={filter.search} onChange={e => setFilter(f => ({ ...f, search: e.target.value }))}
            placeholder="Buscar modelo o marca…"
            className="w-full pl-10 pr-3 py-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-sm focus:outline-none focus:ring-4 focus:ring-primary/10" />
        </label>
      </div>

      {facets.colors.length > 0 && (
        <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Color">
          <span className="text-[10px] font-black text-slate-400 uppercase tracking-widest mr-1">Color</span>
          {facets.colors.map(c => {
            const active = filter.color !== null && normalizeTerm(filter.color) === normalizeTerm(c);
            return (
              <button key={c} type="button" aria-pressed={active}
                onClick={() => setFilter(f => ({ ...f, color: active ? null : c }))}
                className={cn('inline-flex items-center gap-1.5 pl-1.5 pr-3 py-1 rounded-full text-xs font-semibold border transition-colors',
                  active ? 'border-primary bg-primary/10 text-primary' : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:border-primary/50')}>
                <span className="w-4 h-4 rounded-full ring-1 ring-slate-300/80 dark:ring-slate-600" style={{ background: swatchOf(c) }} aria-hidden="true" />
                {c}
              </button>
            );
          })}
          {filtered && (
            <button type="button" onClick={() => setFilter(EMPTY_FILTER)} className="inline-flex items-center gap-1 text-xs font-bold text-slate-400 hover:text-primary ml-1">
              <RotateCcw size={13} aria-hidden="true" /> Limpiar filtros
            </button>
          )}
        </div>
      )}

      {loading && items.length === 0 ? (
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-5">
          {[0, 1, 2, 3, 4, 5].map(i => <Skeleton key={i} className="h-80" />)}
        </div>
      ) : error && items.length === 0 ? (
        <div className="rounded-3xl border border-dashed border-slate-200 dark:border-slate-800 p-10 text-center space-y-3">
          <p className="text-sm text-slate-500 dark:text-slate-400">No pudimos cargar el catálogo: {describeApiError(error)}</p>
          <button type="button" onClick={reload} className="text-sm font-bold text-primary">Reintentar</button>
        </div>
      ) : visible.length === 0 ? (
        <div className="rounded-3xl border border-dashed border-slate-200 dark:border-slate-800 p-10 text-center text-slate-400 space-y-2">
          <Glasses className="mx-auto" aria-hidden="true" />
          <p className="text-sm">{filtered ? 'Ningún modelo coincide con los filtros.' : 'Muy pronto publicaremos nuestros modelos.'}</p>
        </div>
      ) : (
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-5" aria-live="polite">
          {visible.map(item => <CatalogCard key={item.id} item={item} {...(onAsk && { onAsk })} {...(onBook && { onBook })} />)}
        </div>
      )}
    </div>
  );
}
