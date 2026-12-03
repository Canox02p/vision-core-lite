import { useMemo, useState } from 'react';
import { ArrowDownLeft, ArrowUpRight, Activity, Radio, Timer, Users, Zap } from 'lucide-react';
import { cn } from '@/lib/utils';
import { useToast } from '@/context/ToastContext';
import { API_URL } from '@/modules/shared/infrastructure/http-client';
import { useRealtime } from '@/modules/realtime/application/RealtimeContext';
import { resolveRealtimeUrl, type TrafficEntry } from '@/modules/realtime/infrastructure/realtime-client';
import { VIEW_LABELS } from '@/modules/realtime/domain/protocol';

const STATUS_LABEL: Record<string, string> = {
  online: 'Conectado', connecting: 'Conectando…', reconnecting: 'Reconectando…', offline: 'Sin conexión', idle: 'Desconectado',
};

const ROLE_LABEL: Record<string, string> = { ADMIN: 'Administrador', OPTOMETRIST: 'Optometrista', RECEPTIONIST: 'Recepción' };

const clock = (ms: number) => {
  const d = new Date(ms);
  return `${d.toLocaleTimeString('es-MX', { hourCycle: 'h23' })}.${String(d.getMilliseconds()).padStart(3, '0')}`;
};

/** Resumen de una línea de cada mensaje para la bitácora. */
function summary(entry: TrafficEntry): string {
  const m = entry.message;
  switch (m.type) {
    case 'auth': return 'token de sesión (oculto)';
    case 'welcome': return `${m.user.name} · protocolo v${m.protocol}`;
    case 'subscribe': case 'unsubscribe': case 'subscribed': return m.channels.join(', ');
    case 'ping': return m.id ? `id ${m.id.slice(0, 8)}` : 'latido';
    case 'pong': return typeof m.sentAt === 'number' ? `${entry.at - m.sentAt} ms ida y vuelta` : '';
    case 'presence.update': return `vista: ${m.view ?? '—'}${m.editingAppointmentId ? ' · editando una cita' : ''}`;
    case 'presence': return `${m.users.length} en línea: ${m.users.map(u => u.name).join(', ')}`;
    case 'event': return `[${m.channel}] ${m.event.name}${m.event.actor ? ` · por ${m.event.actor.name}` : ''}`;
    case 'intercom': return `${m.kind === 'arrival' ? 'llegó' : 'que pase'} ${m.appointment.patient.name} · de ${m.from.name}`;
    case 'intercom.arrival': case 'intercom.call': return `cita ${m.appointmentId.slice(0, 8)}… (espera ack ${m.id.slice(0, 8)})`;
    case 'ack': return m.ok ? `ok (${m.id.slice(0, 8)})` : `${m.error.code}: ${m.error.message}`;
    case 'error': return `${m.code}: ${m.message}`;
    default: return '';
  }
}

/**
 * Monitor del tiempo real (Socket.IO): hace visible la conexión bidireccional (qué se envía,
 * qué se recibe, latencia y presencia). Útil para presentar y depurar.
 */
export function RealtimeMonitorPage() {
  const { status, latencyMs, presence, traffic, ping, me } = useRealtime();
  const { toast } = useToast();
  const [pinging, setPinging] = useState(false);
  const [onlyEvents, setOnlyEvents] = useState(false);
  const counts = useMemo(() => ({
    out: traffic.filter(t => t.direction === 'out').length,
    in: traffic.filter(t => t.direction === 'in').length,
  }), [traffic]);
  const rows = onlyEvents ? traffic.filter(t => !['ping', 'pong'].includes(t.message.type)) : traffic;

  const sendPing = async () => {
    setPinging(true);
    try {
      toast.info(`Pong recibido en ${await ping()} ms`);
    } catch (err) {
      toast.error((err as Error).message);
    } finally {
      setPinging(false);
    }
  };

  const tiles = [
    { icon: Radio, label: 'Estado', value: STATUS_LABEL[status] ?? status, detail: resolveRealtimeUrl(API_URL) },
    { icon: Timer, label: 'Latencia', value: latencyMs === null ? '—' : `${latencyMs} ms`, detail: 'Ida y vuelta (ping → pong)' },
    { icon: Users, label: 'En línea', value: String(presence.length), detail: 'Usuarios conectados ahora' },
    { icon: Activity, label: 'Mensajes', value: `↑${counts.out} ↓${counts.in}`, detail: 'Enviados / recibidos (últimos 150)' },
  ];

  return (
    <div className="space-y-6">
      <header className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-black text-slate-900 dark:text-white flex items-center gap-3">
            <Radio size={24} className="text-primary" aria-hidden="true" /> Tiempo real
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 max-w-2xl">
            Conexión bidireccional por Socket.IO (WebSocket): el navegador envía comandos (suscripción, presencia, avisos, ping) y el
            servidor empuja eventos al instante a todos los usuarios conectados.
          </p>
        </div>
        <button type="button" onClick={() => void sendPing()} disabled={status !== 'online' || pinging}
          className="bg-primary text-white px-4 py-2.5 rounded-xl font-bold flex items-center gap-2 shadow-lg shadow-primary/20 disabled:opacity-50 w-fit">
          <Zap size={16} aria-hidden="true" /> Enviar ping
        </button>
      </header>

      <div className="grid gap-4 grid-cols-2 xl:grid-cols-4">
        {tiles.map(t => (
          <div key={t.label} className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-100 dark:border-slate-800 shadow-sm p-5">
            <p className="text-xs font-bold uppercase tracking-wider text-slate-400 flex items-center justify-between">
              {t.label} <t.icon size={15} className="text-slate-300" aria-hidden="true" />
            </p>
            <p className="text-2xl font-black text-slate-900 dark:text-white mt-2 tabular-nums">{t.value}</p>
            <p className="text-[11px] text-slate-400 mt-1 truncate">{t.detail}</p>
          </div>
        ))}
      </div>

      <div className="grid gap-4 xl:grid-cols-[2fr_3fr]">
        <section aria-labelledby="presence-heading" className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-100 dark:border-slate-800 shadow-sm p-5">
          <h2 id="presence-heading" className="font-bold text-slate-800 dark:text-white mb-3">Presencia</h2>
          {presence.length === 0 ? <p className="text-sm text-slate-400">Sin datos de presencia.</p> : (
            <table className="w-full text-sm">
              <thead><tr className="text-[10px] uppercase tracking-wider text-slate-400 text-left">
                <th scope="col" className="pb-2">Usuario</th><th scope="col" className="pb-2">Pestañas</th><th scope="col" className="pb-2">Está en</th>
              </tr></thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {presence.map(p => (
                  <tr key={p.userId}>
                    <td className="py-2">
                      <span className="font-semibold text-slate-800 dark:text-white">{p.name}</span>{p.userId === me?.userId && <span className="text-xs text-primary"> (tú)</span>}
                      <span className="block text-[11px] text-slate-400">{ROLE_LABEL[p.role] ?? p.role}</span>
                    </td>
                    <td className="py-2 tabular-nums">{p.connections}</td>
                    <td className="py-2 text-xs text-slate-500">
                      {p.views.map(v => VIEW_LABELS[v] ?? v).join(', ') || '—'}
                      {p.editingAppointmentIds.length > 0 && <span className="block text-amber-600">Editando una cita</span>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </section>

        <section aria-labelledby="traffic-heading" className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-100 dark:border-slate-800 shadow-sm p-5 min-w-0">
          <div className="flex items-center justify-between mb-3">
            <h2 id="traffic-heading" className="font-bold text-slate-800 dark:text-white">Mensajes en vivo</h2>
            <label className="text-xs text-slate-500 flex items-center gap-2 cursor-pointer">
              <input type="checkbox" checked={onlyEvents} onChange={e => setOnlyEvents(e.target.checked)} className="accent-[var(--primary)]" />
              Ocultar latidos
            </label>
          </div>
          <ol className="font-mono text-[11px] max-h-[28rem] overflow-y-auto divide-y divide-slate-50 dark:divide-slate-800/60" aria-live="off">
            {rows.length === 0 && <li className="py-2 text-slate-400">Aún no hay tráfico.</li>}
            {rows.map(t => (
              <li key={t.seq} className="py-1.5 flex items-start gap-2">
                <span className="text-slate-400 shrink-0 tabular-nums">{clock(t.at)}</span>
                {t.direction === 'out'
                  ? <ArrowUpRight size={13} className="text-blue-500 shrink-0 mt-0.5" aria-label="Enviado" />
                  : <ArrowDownLeft size={13} className="text-emerald-500 shrink-0 mt-0.5" aria-label="Recibido" />}
                <span className={cn('shrink-0 font-bold', t.direction === 'out' ? 'text-blue-600 dark:text-blue-400' : 'text-emerald-600 dark:text-emerald-400')}>
                  {t.message.type}
                </span>
                <span className="text-slate-600 dark:text-slate-300 min-w-0 break-words">{summary(t)}</span>
              </li>
            ))}
          </ol>
        </section>
      </div>

      <section className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-100 dark:border-slate-800 shadow-sm p-5 text-sm grid gap-4 md:grid-cols-2">
        <div>
          <h2 className="font-bold text-slate-800 dark:text-white mb-2 flex items-center gap-2"><ArrowUpRight size={15} className="text-blue-500" aria-hidden="true" /> Cliente → Servidor</h2>
          <ul className="space-y-1 text-slate-500 dark:text-slate-400 text-xs">
            <li><code>auth</code> — primer mensaje: autentica con el token de sesión</li>
            <li><code>subscribe</code> / <code>unsubscribe</code> — canales: agenda, pacientes, consultas, configuración, presencia, intercomunicador</li>
            <li><code>presence.update</code> — pantalla actual y cita en edición</li>
            <li><code>intercom.arrival</code> / <code>intercom.call</code> — avisos con confirmación (<code>ack</code>)</li>
            <li><code>ping</code> — latido y medición de latencia</li>
          </ul>
        </div>
        <div>
          <h2 className="font-bold text-slate-800 dark:text-white mb-2 flex items-center gap-2"><ArrowDownLeft size={15} className="text-emerald-500" aria-hidden="true" /> Servidor → Cliente</h2>
          <ul className="space-y-1 text-slate-500 dark:text-slate-400 text-xs">
            <li><code>welcome</code> — sesión aceptada</li>
            <li><code>event</code> — cambio hecho por cualquier usuario (citas, pacientes, consultas…)</li>
            <li><code>presence</code> — quién está conectado y qué hace</li>
            <li><code>intercom</code> — aviso de llegada o “que pase”</li>
            <li><code>ack</code> / <code>error</code> / <code>pong</code> — respuestas</li>
          </ul>
        </div>
      </section>
    </div>
  );
}
