import { cn } from '@/lib/utils';
import { swatchOf } from '../domain/catalog';

/** Puntos de color con su nombre (accesible: el nombre se lee aunque no se vea el color). */
export function ColorSwatches({ colors, className, max = 6 }: { colors: string[]; className?: string; max?: number }) {
  if (colors.length === 0) return null;
  const shown = colors.slice(0, max);
  return (
    <ul className={cn('flex flex-wrap items-center gap-1.5', className)} aria-label={`Colores: ${colors.join(', ')}`}>
      {shown.map(c => (
        <li key={c} title={c} className="w-4 h-4 rounded-full ring-1 ring-slate-300/80 dark:ring-slate-600 shadow-inner" style={{ background: swatchOf(c) }}>
          <span className="sr-only">{c}</span>
        </li>
      ))}
      {colors.length > max && <li className="text-[11px] text-slate-400">+{colors.length - max}</li>}
    </ul>
  );
}
