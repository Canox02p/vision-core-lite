import { useEffect, useId, useRef, type ReactNode, type RefObject } from 'react';
import { motion, AnimatePresence, useReducedMotion } from 'motion/react';
import { X } from 'lucide-react';
import { cn } from '@/lib/utils';

const FOCUSABLE =
  'a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

interface Props {
  isOpen: boolean;
  onClose: () => void;
  /** Título visible; también nombra el diálogo para lectores de pantalla. */
  title: string;
  subtitle?: string;
  icon?: ReactNode;
  children: ReactNode;
  /** Bloquea el cierre (Escape, clic afuera, botón X) mientras se guarda. */
  busy?: boolean;
  /** Elemento que recibe el foco al abrir (por defecto, el primero enfocable). */
  initialFocusRef?: RefObject<HTMLElement | null>;
  className?: string;
}

/**
 * Contenedor de modal con la estética de la app (mismo overlay, radios y sombras
 * que NewPrescriptionModal) y lo básico de accesibilidad: role="dialog",
 * aria-modal, foco inicial, foco atrapado con Tab, Escape para cerrar y foco
 * devuelto al disparador al cerrar. Respeta prefers-reduced-motion.
 */
export function ModalShell({ isOpen, onClose, title, subtitle, icon, children, busy, initialFocusRef, className }: Props) {
  const reduceMotion = useReducedMotion();
  const panelRef = useRef<HTMLDivElement>(null);
  const titleId = useId();
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  const busyRef = useRef(busy);
  busyRef.current = busy;

  useEffect(() => {
    if (!isOpen) return;
    const previouslyFocused = document.activeElement as HTMLElement | null;

    const focusTimer = window.setTimeout(() => {
      const target = initialFocusRef?.current
        ?? panelRef.current?.querySelector<HTMLElement>('[data-autofocus]')
        ?? panelRef.current?.querySelector<HTMLElement>(FOCUSABLE);
      target?.focus();
    }, 30);

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        // Un menú desplegable abierto (SelectMenu) consume su propio Escape.
        if (panelRef.current?.querySelector('[aria-haspopup][aria-expanded="true"]')) return;
        if (!busyRef.current) {
          e.stopPropagation();
          onCloseRef.current();
        }
        return;
      }
      if (e.key !== 'Tab' || !panelRef.current) return;
      const nodes = Array.from(panelRef.current.querySelectorAll<HTMLElement>(FOCUSABLE))
        .filter(n => n.offsetParent !== null || n === document.activeElement);
      if (nodes.length === 0) return;
      const first = nodes[0];
      const last = nodes[nodes.length - 1];
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    };

    document.addEventListener('keydown', onKeyDown);
    return () => {
      window.clearTimeout(focusTimer);
      document.removeEventListener('keydown', onKeyDown);
      if (previouslyFocused && document.contains(previouslyFocused)) previouslyFocused.focus();
    };
  }, [isOpen, initialFocusRef]);

  return (
    <AnimatePresence>
      {isOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <motion.div
            initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
            className="absolute inset-0 bg-slate-900/20 dark:bg-slate-950/60 backdrop-blur-sm"
            onClick={busy ? undefined : onClose}
            aria-hidden="true"
          />
          <motion.div
            ref={panelRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby={titleId}
            initial={reduceMotion ? { opacity: 0 } : { scale: 0.92, opacity: 0, y: 20 }}
            animate={reduceMotion ? { opacity: 1 } : { scale: 1, opacity: 1, y: 0 }}
            exit={reduceMotion ? { opacity: 0 } : { scale: 0.92, opacity: 0, y: 20 }}
            className={cn(
              'relative w-full max-w-2xl bg-white dark:bg-slate-950 rounded-[2.5rem] shadow-2xl border border-slate-100 dark:border-slate-800 p-8 max-h-[92vh] overflow-y-auto',
              className,
            )}
          >
            <div className="flex items-start justify-between gap-4 mb-6">
              <div className="flex items-start gap-3 min-w-0">
                {icon && (
                  <div className="p-2.5 rounded-2xl bg-primary/10 text-primary flex-shrink-0">{icon}</div>
                )}
                <div className="min-w-0">
                  <h2 id={titleId} className="text-xl font-bold text-slate-900 dark:text-white">{title}</h2>
                  {subtitle && <p className="text-xs text-slate-400 mt-0.5">{subtitle}</p>}
                </div>
              </div>
              <button
                type="button"
                aria-label="Cerrar"
                onClick={onClose}
                disabled={busy}
                className="p-2 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-full text-slate-400 transition-colors disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
              >
                <X size={20} />
              </button>
            </div>
            {children}
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
