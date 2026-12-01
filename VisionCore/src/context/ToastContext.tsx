import React, { createContext, useContext, useState, useCallback, useMemo } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { CheckCircle2, XCircle, AlertTriangle, Info, X } from 'lucide-react';
import { cn } from '@/lib/utils';

type ToastType = 'success' | 'error' | 'warning' | 'info';

interface ToastItem {
  id: string;
  type: ToastType;
  message: string;
}

interface ToastContextType {
  toast: {
    success: (message: string) => void;
    error: (message: string) => void;
    warning: (message: string) => void;
    info: (message: string) => void;
  };
}

const ToastContext = createContext<ToastContextType | undefined>(undefined);

const TOAST_META: Record<ToastType, { icon: React.ElementType; bg: string; border: string; icon_color: string; text: string }> = {
  success: { icon: CheckCircle2, bg: 'bg-white dark:bg-slate-900', border: 'border-emerald-200 dark:border-emerald-800/40', icon_color: 'text-emerald-500', text: 'text-slate-800 dark:text-white' },
  error:   { icon: XCircle,      bg: 'bg-white dark:bg-slate-900', border: 'border-red-200 dark:border-red-800/40',     icon_color: 'text-red-500',     text: 'text-slate-800 dark:text-white' },
  warning: { icon: AlertTriangle, bg: 'bg-white dark:bg-slate-900', border: 'border-amber-200 dark:border-amber-800/40',  icon_color: 'text-amber-500',   text: 'text-slate-800 dark:text-white' },
  info:    { icon: Info,          bg: 'bg-white dark:bg-slate-900', border: 'border-blue-200 dark:border-blue-800/40',    icon_color: 'text-blue-500',    text: 'text-slate-800 dark:text-white' },
};

const DURATION = 4000;

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const dismiss = useCallback((id: string) => {
    setToasts(prev => prev.filter(t => t.id !== id));
  }, []);

  const show = useCallback((type: ToastType, message: string) => {
    const id = `${Date.now()}-${Math.random()}`;
    setToasts(prev => [...prev.slice(-4), { id, type, message }]);
    setTimeout(() => dismiss(id), DURATION);
  }, [dismiss]);

  // Memoizado: `show` es estable (useCallback), así que `toast` mantiene su
  // referencia entre renders. Esto evita que los componentes que usan `toast`
  // en dependencias (p. ej. un useEffect/useCallback de carga) se re-disparen
  // cada vez que aparece o desaparece un toast (causaba parpadeos en las listas).
  const toast = useMemo(() => ({
    success: (m: string) => show('success', m),
    error:   (m: string) => show('error', m),
    warning: (m: string) => show('warning', m),
    info:    (m: string) => show('info', m),
  }), [show]);

  const value = useMemo(() => ({ toast }), [toast]);

  return (
    <ToastContext.Provider value={value}>
      {children}
      <div className="fixed top-5 right-5 z-[9999] flex flex-col gap-3 pointer-events-none">
        <AnimatePresence mode="popLayout">
          {toasts.map(t => {
            const meta = TOAST_META[t.type];
            const Icon = meta.icon;
            return (
              <motion.div
                key={t.id}
                layout
                initial={{ opacity: 0, x: 60, scale: 0.95 }}
                animate={{ opacity: 1, x: 0, scale: 1 }}
                exit={{ opacity: 0, x: 60, scale: 0.95 }}
                transition={{ type: 'spring', stiffness: 300, damping: 25 }}
                className={cn(
                  "pointer-events-auto flex items-start gap-3 px-4 py-3.5 rounded-2xl border shadow-xl shadow-slate-200/50 dark:shadow-none min-w-[280px] max-w-sm",
                  meta.bg, meta.border
                )}
              >
                <Icon size={18} className={cn("flex-shrink-0 mt-0.5", meta.icon_color)} />
                <p className={cn("flex-1 text-sm font-medium leading-snug", meta.text)}>{t.message}</p>
                <button
                  type="button"
                  onClick={() => dismiss(t.id)}
                  aria-label="Cerrar notificación"
                  title="Cerrar"
                  className="flex-shrink-0 text-slate-300 dark:text-slate-600 hover:text-slate-500 dark:hover:text-slate-400 transition-colors mt-0.5"
                >
                  <X size={15} />
                </button>
              </motion.div>
            );
          })}
        </AnimatePresence>
      </div>
    </ToastContext.Provider>
  );
}

export function useToast() {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error('useToast must be used within ToastProvider');
  return ctx;
}
