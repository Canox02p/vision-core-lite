import { useState, useRef, useEffect } from 'react';
import { ChevronDown, Check } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { cn } from '@/lib/utils';

export interface SelectOption { value: string; label: string }

interface Props {
  value: string;
  onChange: (value: string) => void;
  options: SelectOption[];
  /** Texto antes del valor, ej. "Ordenar por: ". */
  prefix?: string;
  ariaLabel?: string;
  /** Alineación del menú respecto al botón. */
  menuAlign?: 'left' | 'right';
  className?: string;
  disabled?: boolean;
}

/**
 * Dropdown propio con la estética de la app (redondeado, sombra suave, acento del
 * tema). Reemplaza a los <select> nativos, cuya lista desplegable la dibuja el
 * sistema operativo y no se puede estilizar.
 */
export function SelectMenu({ value, onChange, options, prefix, ariaLabel, menuAlign = 'right', className, disabled }: Props) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onOutside = (e: MouseEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false); };
    const onEsc = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('mousedown', onOutside);
    document.addEventListener('keydown', onEsc);
    return () => {
      document.removeEventListener('mousedown', onOutside);
      document.removeEventListener('keydown', onEsc);
    };
  }, []);

  const current = options.find(o => o.value === value) ?? options[0];

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={() => { if (!disabled) setOpen(o => !o); }}
        disabled={disabled}
        aria-haspopup="menu"
        aria-label={ariaLabel}
        {...(open ? { 'aria-expanded': 'true' as const } : { 'aria-expanded': 'false' as const })}
        className={cn(
          'flex items-center gap-2 px-4 py-3 text-sm font-medium rounded-xl border transition-colors bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300',
          open ? 'border-primary/40 ring-2 ring-primary/20' : 'border-transparent hover:bg-slate-100 dark:hover:bg-slate-700',
          disabled && 'opacity-60 cursor-not-allowed hover:bg-slate-50 dark:hover:bg-slate-800',
          className,
        )}
      >
        <span className="truncate">{prefix}{current?.label}</span>
        <ChevronDown size={15} className={cn('text-slate-400 transition-transform duration-200 flex-shrink-0', open && 'rotate-180')} />
      </button>

      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, y: -6, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -6, scale: 0.98 }}
            transition={{ duration: 0.15, ease: [0.16, 1, 0.3, 1] }}
            className={cn(
              'absolute mt-2 min-w-full w-max max-w-[16rem] max-h-72 overflow-y-auto z-50 p-1.5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-100 dark:border-slate-800 shadow-xl shadow-slate-900/10 dark:shadow-black/40',
              menuAlign === 'right' ? 'right-0' : 'left-0',
            )}
          >
            {options.map(o => {
              const active = o.value === value;
              return (
                <button
                  key={o.value}
                  type="button"
                  onClick={() => { onChange(o.value); setOpen(false); }}
                  className={cn(
                    'w-full flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-sm font-medium text-left transition-colors',
                    active ? 'bg-primary/10 text-primary' : 'text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800',
                  )}
                >
                  <span className="flex-1 truncate">{o.label}</span>
                  {active && <Check size={15} className="flex-shrink-0" />}
                </button>
              );
            })}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
