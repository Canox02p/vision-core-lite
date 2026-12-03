import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import type { LucideIcon } from 'lucide-react';

interface Props {
  label: string;
  value: ReactNode;
  detail?: ReactNode;
  icon: LucideIcon;
  to?: string;
}

/** Cifra destacada: una sola magnitud no necesita gráfica. */
export function KpiTile({ label, value, detail, icon: Icon, to }: Props) {
  const body = (
    <>
      <div className="flex items-center justify-between">
        <p className="text-xs font-bold uppercase tracking-wider text-slate-400">{label}</p>
        <Icon size={16} className="text-slate-300 dark:text-slate-600" aria-hidden="true" />
      </div>
      <p className="text-3xl font-black text-slate-900 dark:text-white tabular-nums mt-2">{value}</p>
      {detail && <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">{detail}</p>}
    </>
  );
  const cls = 'block bg-white dark:bg-slate-900 rounded-3xl border border-slate-100 dark:border-slate-800 shadow-sm p-5';
  return to
    ? <Link to={to} className={`${cls} hover:border-primary/40 transition-colors focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-primary/20`}>{body}</Link>
    : <div className={cls}>{body}</div>;
}
