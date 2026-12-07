import { CalendarPlus, MessageCircleMore } from 'lucide-react';
import { cn } from '@/lib/utils';
import { defaultImageOf, formatPrice, imageOf, type CatalogItem } from '../domain/catalog';
import { ColorSwatches } from './ColorSwatches';

interface Props {
  item: CatalogItem;
  /** "Preguntar por chat" (la landing abre el chat con una pregunta lista). */
  onAsk?: (item: CatalogItem) => void;
  /** "Agendar prueba" (la landing abre el formulario de cita). */
  onBook?: (item: CatalogItem) => void;
}

/** Tarjeta del catálogo público: ilustración 4:3, precio, colores y disponibilidad. */
export function CatalogCard({ item, onAsk, onBook }: Props) {
  return (
    <article className="group flex flex-col bg-white dark:bg-slate-900 rounded-3xl border border-slate-100 dark:border-slate-800 shadow-sm overflow-hidden transition-shadow hover:shadow-lg hover:shadow-slate-200/60 dark:hover:shadow-none">
      <div className="relative aspect-[4/3] bg-slate-100 dark:bg-slate-800 overflow-hidden">
        <img src={imageOf(item)} alt={item.name} loading="lazy" decoding="async"
          onError={e => { e.currentTarget.src = defaultImageOf(item.category); }}
          className="w-full h-full object-cover transition-transform duration-500 ease-out-strong group-hover:scale-[1.03] dark:brightness-[.93]" />
        <span className="absolute top-3 left-3 text-[11px] font-bold px-2.5 py-1 rounded-full bg-white/90 dark:bg-slate-900/85 text-slate-600 dark:text-slate-300 backdrop-blur">
          {item.categoryLabel}
        </span>
        <span className={cn('absolute top-3 right-3 text-[11px] font-bold px-2.5 py-1 rounded-full backdrop-blur',
          item.inStock ? 'bg-emerald-50/95 text-emerald-700 dark:bg-emerald-950/80 dark:text-emerald-300' : 'bg-amber-50/95 text-amber-700 dark:bg-amber-950/80 dark:text-amber-300')}>
          {item.inStock ? 'Disponible' : 'Bajo pedido'}
        </span>
      </div>
      <div className="flex-1 flex flex-col p-5 gap-3">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h3 className="font-black text-slate-900 dark:text-white leading-tight">{item.name}</h3>
            {item.brand && <p className="text-xs text-slate-400 mt-0.5">{item.brand}</p>}
          </div>
          <p className="text-lg font-black text-primary whitespace-nowrap">{formatPrice(item.price)}</p>
        </div>
        {item.description && <p className="text-sm text-slate-500 dark:text-slate-400 line-clamp-2">{item.description}</p>}
        <div className="mt-auto flex items-center justify-between gap-2 pt-1">
          <ColorSwatches colors={item.colors} />
          <div className="flex items-center gap-1">
            {onAsk && (
              <button type="button" onClick={() => onAsk(item)} title="Preguntar por chat" aria-label={`Preguntar por ${item.name} en el chat`}
                className="p-2 rounded-xl text-slate-500 hover:text-primary hover:bg-primary/10 transition-colors">
                <MessageCircleMore size={18} aria-hidden="true" />
              </button>
            )}
            {onBook && (
              <button type="button" onClick={() => onBook(item)}
                className="px-3 py-2 rounded-xl text-xs font-bold text-primary bg-primary/10 hover:bg-primary/15 inline-flex items-center gap-1.5 transition-colors">
                <CalendarPlus size={14} aria-hidden="true" /> Agendar
              </button>
            )}
          </div>
        </div>
      </div>
    </article>
  );
}
