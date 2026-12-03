import { Link } from 'react-router-dom';
import { cn } from '@/lib/utils';
import { useRealtime } from '@/modules/realtime/application/RealtimeContext';
import { VIEW_LABELS } from '@/modules/realtime/domain/protocol';

const STATUS: Record<string, { label: string; dot: string }> = {
  online: { label: 'En línea', dot: 'bg-emerald-500' },
  connecting: { label: 'Conectando…', dot: 'bg-amber-400 animate-pulse' },
  reconnecting: { label: 'Reconectando…', dot: 'bg-amber-400 animate-pulse' },
  offline: { label: 'Sin conexión', dot: 'bg-red-500' },
  idle: { label: 'Desconectado', dot: 'bg-slate-300' },
};

const initials = (name: string) => name.replace(/\(.*?\)/g, '').trim().split(/\s+/).slice(0, 2).map(w => w[0]).join('').toUpperCase();

/** Estado de la conexión en tiempo real (Socket.IO) y quién más está conectado (en el menú lateral). */
export function ConnectionPanel() {
  const { status, latencyMs, presence, me } = useRealtime();
  const meta = STATUS[status] ?? STATUS.idle!;
  const others = presence.filter(p => p.userId !== me?.userId);

  return (
    <div className="hidden md:block px-1 space-y-2">
      <Link to="/app/tiempo-real" className="flex items-center gap-2 text-[11px] font-semibold text-slate-500 hover:text-primary" title="Ver monitor de tiempo real">
        <span className={cn('w-2 h-2 rounded-full', meta.dot)} aria-hidden="true" />
        <span role="status">{meta.label}{status === 'online' && latencyMs !== null ? ` · ${latencyMs} ms` : ''}</span>
      </Link>
      {status === 'online' && (
        <div>
          <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1">
            {others.length === 0 ? 'Nadie más conectado' : `También conectados (${others.length})`}
          </p>
          <ul className="space-y-1">
            {others.map(p => (
              <li key={p.userId} className="flex items-center gap-2 text-xs" title={p.views.map(v => VIEW_LABELS[v] ?? v).join(', ')}>
                <span className="relative w-6 h-6 rounded-full bg-primary/10 text-primary text-[10px] font-black flex items-center justify-center shrink-0">
                  {initials(p.name)}
                  <span className="absolute -bottom-0.5 -right-0.5 w-2 h-2 rounded-full bg-emerald-500 ring-2 ring-white dark:ring-slate-900" aria-hidden="true" />
                </span>
                <span className="min-w-0">
                  <span className="block font-semibold text-slate-700 dark:text-slate-200 truncate">{p.name}</span>
                  <span className="block text-[10px] text-slate-400 truncate">
                    {p.editingAppointmentIds.length > 0 ? 'Editando una cita' : p.views.map(v => VIEW_LABELS[v] ?? v).join(', ') || 'En línea'}
                  </span>
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
