import { useMemo, useState } from 'react';
import { ExternalLink, Eye, EyeOff, Glasses, Lock, Pencil, Plus, Search } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Skeleton } from '@/components/common/Skeleton';
import { useToast } from '@/context/ToastContext';
import { useAuth } from '@/modules/auth/application/AuthContext';
import { describeApiError } from '@/modules/shared/domain/api-error';
import { CATALOG_CATEGORIES, CATEGORY_LABELS, defaultImageOf, formatPrice, imageOf, normalizeTerm, type CatalogCategory, type CatalogItemAdmin } from '../domain/catalog';
import { useCatalogAdmin } from '../application/useCatalogAdmin';
import { CatalogItemFormModal } from './CatalogItemFormModal';
import { ColorSwatches } from './ColorSwatches';

/**
 * Sección "Catálogo" del panel. Todo el personal la consulta (incluidos los
 * artículos ocultos, para responder dudas); solo el administrador da de alta,
 * edita y publica u oculta. El backend aplica la misma regla.
 */
export function CatalogAdminView() {
  const { user } = useAuth();
  const canEdit = user?.role === 'ADMIN';
  const { items, loading, error, save, setActive } = useCatalogAdmin();
  const { toast } = useToast();
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState<CatalogCategory | null>(null);
  const [editing, setEditing] = useState<CatalogItemAdmin | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);

  const list = useMemo(() => {
    const q = normalizeTerm(search);
    return items
      .filter(i => !category || i.category === category)
      .filter(i => !q || normalizeTerm([i.name, i.brand ?? '', ...i.colors].join(' ')).includes(q))
      .sort((a, b) => Number(b.active) - Number(a.active)
        || CATALOG_CATEGORIES.indexOf(a.category) - CATALOG_CATEGORIES.indexOf(b.category)
        || a.name.localeCompare(b.name, 'es'));
  }, [items, search, category]);

  const published = items.filter(i => i.active).length;

  const toggle = async (item: CatalogItemAdmin) => {
    setBusyId(item.id);
    const result = await setActive(item.id, !item.active);
    setBusyId(null);
    if (!result.ok) return toast.error(describeApiError(result.error));
    toast.success(result.data.active ? `“${item.name}” ya se ve en la página pública` : `“${item.name}” quedó oculto de la página pública`);
  };

  return (
    <div className="space-y-6">
      <header className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-black text-slate-900 dark:text-white">Catálogo</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Armazones, lentes de sol, micas y lentes de contacto de la página pública · {published} publicados de {items.length}
          </p>
        </div>
        <div className="flex items-center gap-2 shrink-0 whitespace-nowrap">
          <a href="/#catalogo" target="_blank" rel="noopener" className="text-xs font-bold text-primary px-3 py-2 rounded-xl hover:bg-primary/10 inline-flex items-center gap-1.5">
            <ExternalLink size={14} aria-hidden="true" /> Ver página pública
          </a>
          {canEdit && (
            <button type="button" onClick={() => { setEditing(null); setFormOpen(true); }}
              className="bg-primary text-white px-4 py-2.5 rounded-xl font-bold flex items-center gap-2 shadow-lg shadow-primary/20 hover:scale-105 active:scale-95 transition-transform">
              <Plus size={18} aria-hidden="true" /> Nuevo artículo
            </button>
          )}
        </div>
      </header>

      {!canEdit && (
        <p className="flex items-center gap-2 text-sm text-slate-500 dark:text-slate-400 bg-white dark:bg-slate-900 border border-slate-100 dark:border-slate-800 rounded-2xl px-4 py-3">
          <Lock size={16} className="text-slate-400 shrink-0" aria-hidden="true" />
          Puedes consultar el catálogo y sus precios. Solo el administrador puede modificarlo.
        </p>
      )}

      <div className="flex flex-col md:flex-row gap-3">
        <label className="relative block flex-1">
          <span className="sr-only">Buscar en el catálogo</span>
          <Search size={18} className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400" aria-hidden="true" />
          <input type="search" value={search} onChange={e => setSearch(e.target.value)} placeholder="Buscar por modelo, marca o color"
            className="w-full pl-11 pr-4 py-3 rounded-2xl bg-white dark:bg-slate-900 border border-slate-100 dark:border-slate-800 focus:outline-none focus:ring-4 focus:ring-primary/10" />
        </label>
        <div className="flex gap-1 overflow-x-auto bg-white dark:bg-slate-900 border border-slate-100 dark:border-slate-800 rounded-2xl p-1" role="group" aria-label="Categoría">
          {[null, ...CATALOG_CATEGORIES].map(c => (
            <button key={c ?? 'all'} type="button" aria-pressed={category === c} onClick={() => setCategory(c)}
              className={cn('px-3 py-2 rounded-xl text-sm font-semibold whitespace-nowrap transition-colors',
                category === c ? 'bg-primary text-white' : 'text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800')}>
              {c ? CATEGORY_LABELS[c] : 'Todo'}
            </button>
          ))}
        </div>
      </div>

      <section className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-100 dark:border-slate-800 shadow-sm overflow-hidden">
        {loading && items.length === 0 ? (
          <div className="p-6 space-y-3">{[0, 1, 2, 3].map(i => <Skeleton key={i} className="h-16" />)}</div>
        ) : error && items.length === 0 ? (
          <p className="p-6 text-sm text-red-600 dark:text-red-400 font-medium">{describeApiError(error)}</p>
        ) : list.length === 0 ? (
          <div className="p-10 text-center text-slate-400">
            <Glasses className="mx-auto mb-2" aria-hidden="true" />
            {items.length === 0 ? 'Aún no hay artículos en el catálogo.' : 'Ningún artículo coincide con la búsqueda.'}
          </div>
        ) : (
          <ul className="divide-y divide-slate-100 dark:divide-slate-800">
            {list.map(item => (
              <li key={item.id} className={cn('flex items-center gap-4 px-4 sm:px-5 py-3.5', !item.active && 'bg-slate-50/70 dark:bg-slate-950/30')}>
                <img src={imageOf(item)} alt="" loading="lazy" onError={e => { e.currentTarget.src = defaultImageOf(item.category); }}
                  className={cn('w-20 aspect-[4/3] object-cover rounded-xl border border-slate-100 dark:border-slate-800 shrink-0 dark:brightness-[.93]', !item.active && 'opacity-50 grayscale')} />
                <div className="flex-1 min-w-0">
                  <p className="flex items-center gap-2 flex-wrap">
                    <span className={cn('font-bold truncate', item.active ? 'text-slate-800 dark:text-white' : 'text-slate-400')}>{item.name}</span>
                    {!item.active && <span className="text-[10px] font-black uppercase tracking-wider px-2 py-0.5 rounded-full bg-slate-200 dark:bg-slate-800 text-slate-500">Oculto</span>}
                    {!item.inStock && <span className="text-[10px] font-black uppercase tracking-wider px-2 py-0.5 rounded-full bg-amber-100 dark:bg-amber-950/50 text-amber-700 dark:text-amber-300">Bajo pedido</span>}
                  </p>
                  <p className="text-xs text-slate-400 truncate">{[item.categoryLabel, item.brand].filter(Boolean).join(' · ')}</p>
                  <ColorSwatches colors={item.colors} className="mt-1.5" />
                </div>
                <p className="font-black text-slate-800 dark:text-white whitespace-nowrap">{formatPrice(item.price)}</p>
                {canEdit && (
                  <div className="flex items-center gap-1 shrink-0">
                    <button type="button" onClick={() => { setEditing(item); setFormOpen(true); }} aria-label={`Editar ${item.name}`} title="Editar"
                      className="p-2 rounded-xl text-slate-500 hover:text-primary hover:bg-primary/10"><Pencil size={17} aria-hidden="true" /></button>
                    <button type="button" onClick={() => void toggle(item)} disabled={busyId === item.id}
                      aria-label={item.active ? `Ocultar ${item.name} de la página` : `Publicar ${item.name}`} title={item.active ? 'Desactivar (ocultar)' : 'Activar (publicar)'}
                      className={cn('p-2 rounded-xl disabled:opacity-50', item.active ? 'text-slate-500 hover:text-amber-600 hover:bg-amber-50 dark:hover:bg-amber-950/30' : 'text-emerald-600 hover:bg-emerald-50 dark:hover:bg-emerald-950/30')}>
                      {item.active ? <EyeOff size={17} aria-hidden="true" /> : <Eye size={17} aria-hidden="true" />}
                    </button>
                  </div>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>

      {canEdit && (
        <CatalogItemFormModal isOpen={formOpen} onClose={() => setFormOpen(false)} item={editing} onSave={save}
          onSaved={saved => toast.success(editing ? 'Cambios guardados' : `“${saved.name}” agregado al catálogo`)} />
      )}
    </div>
  );
}
