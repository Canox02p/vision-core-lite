import { cn } from '@/lib/utils';

/** Bloque de carga con pulso suave. Da sensación de "cargando", no de trabado. */
export function Skeleton({ className }: { className?: string }) {
  return (
    <div
      className={cn(
        'animate-pulse rounded-2xl bg-slate-200/70 dark:bg-slate-800/70',
        className,
      )}
    />
  );
}

/** Spinner circular con el color del tema (respeta el color elegido). */
export function Spinner({ size = 22, className }: { size?: number; className?: string }) {
  return (
    <span
      role="status"
      aria-label="Cargando"
      style={{ width: size, height: size, borderWidth: Math.max(2, Math.round(size / 10)) }}
      className={cn(
        'inline-block animate-spin rounded-full border-primary/25 border-t-primary',
        className,
      )}
    />
  );
}
