import type { ReactNode } from 'react';
import { AlertCircle } from 'lucide-react';
import { motion } from 'motion/react';
import { cn } from '@/lib/utils';

/** Clases compartidas de los campos de formulario. */
export const inputClass =
  'w-full px-4 py-3 bg-slate-50 dark:bg-slate-900 rounded-2xl border border-slate-100 dark:border-slate-800 outline-none focus:ring-4 focus:ring-primary/10 focus:border-primary/30 transition-all text-slate-800 dark:text-white text-sm placeholder:text-slate-400 disabled:opacity-60 disabled:cursor-not-allowed';

export const inputErrorClass = 'border-red-300 dark:border-red-800/60 focus:ring-red-500/10';

export const labelClass = 'text-[10px] font-black text-slate-400 uppercase tracking-widest ml-1';

interface FieldProps {
  label: string;
  /** id del control; enlaza <label htmlFor> y los mensajes con aria-describedby. */
  htmlFor?: string;
  required?: boolean;
  hint?: ReactNode;
  error?: string | null;
  children: ReactNode;
  className?: string;
  /** Para grupos (radios): usa <fieldset>/<legend> en lugar de <label>. */
  asGroup?: boolean;
}

export const hintId = (id: string) => `${id}-hint`;
export const errorId = (id: string) => `${id}-error`;

/** Etiqueta + control + pista + error, accesible. */
export function FormField({ label, htmlFor, required, hint, error, children, className, asGroup }: FieldProps) {
  const labelNode = (
    <>
      {label}
      {required && <span aria-hidden="true"> *</span>}
      {required && <span className="sr-only"> (obligatorio)</span>}
    </>
  );
  const messages = (
    <>
      {hint && !error && htmlFor && (
        <p id={hintId(htmlFor)} className="text-[11px] text-slate-400 ml-1">{hint}</p>
      )}
      {error && (
        <p id={htmlFor ? errorId(htmlFor) : undefined} role="alert" className="text-[11px] font-semibold text-red-500 ml-1">
          {error}
        </p>
      )}
    </>
  );

  if (asGroup) {
    return (
      <fieldset className={cn('space-y-1.5 min-w-0', className)}>
        <legend className={cn(labelClass, 'mb-1.5')}>{labelNode}</legend>
        {children}
        {messages}
      </fieldset>
    );
  }

  return (
    <div className={cn('space-y-1.5 min-w-0', className)}>
      <label htmlFor={htmlFor} className={cn(labelClass, 'block')}>{labelNode}</label>
      {children}
      {messages}
    </div>
  );
}

/** aria-describedby/aria-invalid de un control según su pista/error. */
export function describedBy(id: string, { hint, error }: { hint?: boolean; error?: string | null }) {
  const ids = [error ? errorId(id) : null, hint && !error ? hintId(id) : null].filter(Boolean);
  return {
    'aria-describedby': ids.length ? ids.join(' ') : undefined,
    'aria-invalid': error ? true : undefined,
  } as const;
}

/** Aviso de error de formulario. */
export function FormAlert({ message }: { message: string }) {
  return (
    <motion.div
      initial={{ opacity: 0, y: -4 }} animate={{ opacity: 1, y: 0 }}
      role="alert"
      className="flex items-start gap-2 px-4 py-3 bg-red-50 dark:bg-red-900/10 border border-red-200 dark:border-red-800/30 rounded-2xl"
    >
      <AlertCircle size={16} className="text-red-500 flex-shrink-0 mt-0.5" />
      <p className="text-sm text-red-600 dark:text-red-400 font-medium">{message}</p>
    </motion.div>
  );
}
