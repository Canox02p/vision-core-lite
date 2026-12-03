import { Link } from 'react-router-dom';
import { BellRing, CalendarCheck2, CalendarDays, Clock, UserPlus, UserX } from 'lucide-react';
import { Skeleton } from '@/components/common/Skeleton';
import { describeApiError } from '@/modules/shared/domain/api-error';
import { useAuth } from '@/modules/auth/application/AuthContext';
import { useClinicSettings } from '@/modules/settings/application/ClinicSettingsContext';
import { ROLE_LABELS } from '@/modules/auth/domain/auth';
import { AppointmentStatusBadge } from '@/modules/appointments';
import { useDashboard } from '@/modules/dashboard/application/useDashboard';
import { activeCount } from '@/modules/dashboard/domain/dashboard';
import { KpiTile } from '@/modules/dashboard/ui/KpiTile';
import { WeekBarChart } from '@/modules/dashboard/ui/WeekBarChart';

const time = (iso: string) => new Date(iso).toLocaleTimeString('es-MX', { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
const dayLabel = (iso: string) => {
  const s = new Date(iso).toLocaleDateString('es-MX', { weekday: 'short', day: 'numeric', month: 'short' });
  return s.charAt(0).toUpperCase() + s.slice(1);
};
/** "YYYY-MM-DD" del instante en la zona de la clínica. */
const keyIn = (iso: string, timeZone: string) => new Intl.DateTimeFormat('en-CA', { timeZone }).format(new Date(iso));

/** Panel de inicio: indicadores operativos básicos y lo que sigue en la agenda. */
export function HomeView() {
  const { user, clinic } = useAuth();
  const { summary, error, loading } = useDashboard();
  const { settings } = useClinicSettings();

  return (
    <div className="space-y-6">
      <header>
        <p className="text-sm text-slate-500 dark:text-slate-400">{settings?.name ?? clinic?.name}</p>
        <h1 className="text-2xl font-black text-slate-900 dark:text-white">Hola, {user?.name.split(' ')[0]}</h1>
        {user && <p className="text-xs text-slate-400">{ROLE_LABELS[user.role]}</p>}
      </header>

      {error && <p className="text-sm text-red-600 dark:text-red-400 font-medium">{describeApiError(error)}</p>}

      {loading || !summary ? (
        <div className="grid gap-4 grid-cols-2 xl:grid-cols-5">{[0, 1, 2, 3, 4].map(i => <Skeleton key={i} className="h-28 rounded-3xl" />)}</div>
      ) : (
        <>
          <div className="grid gap-4 grid-cols-2 xl:grid-cols-5">
            <KpiTile label="Citas hoy" icon={CalendarDays} to="/app/agenda" value={activeCount(summary.today)}
              detail={`${summary.today.pending} pendientes · ${summary.today.completed} atendidas`} />
            <KpiTile label="Esta semana" icon={CalendarCheck2} value={activeCount(summary.week)}
              detail={summary.week.cancelled === 0 ? 'Sin cancelaciones' : `${summary.week.cancelled} ${summary.week.cancelled === 1 ? 'cancelada' : 'canceladas'}`} />
            <KpiTile label="Pacientes nuevos" icon={UserPlus} to="/app/pacientes" value={summary.month.newPatients}
              detail={`Este mes · ${summary.month.consultations} consultas`} />
            <KpiTile label="Inasistencia" icon={UserX}
              value={summary.noShowRate.rate === null ? '—' : `${Math.round(summary.noShowRate.rate * 100)}%`}
              detail={summary.noShowRate.rate === null
                ? `Sin citas cerradas en ${summary.noShowRate.windowDays} días`
                : `${summary.noShowRate.noShow} de ${summary.noShowRate.noShow + summary.noShowRate.completed} · últimos ${summary.noShowRate.windowDays} días`} />
            <KpiTile label="Revisiones" icon={BellRing} to="/app/revisiones" value={summary.pendingFollowUps}
              detail="Pendientes en 30 días, sin cita" />
          </div>

          <div className="grid gap-4 lg:grid-cols-[3fr_2fr]">
            <WeekBarChart week={summary.week} todayKey={keyIn(summary.generatedAt, summary.timezone)} />

            <section aria-labelledby="upcoming-heading" className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-100 dark:border-slate-800 shadow-sm">
              <div className="flex items-center justify-between px-5 pt-5">
                <h2 id="upcoming-heading" className="font-bold text-slate-800 dark:text-white">Próximas citas</h2>
                <Link to="/app/agenda" className="text-xs font-bold text-primary hover:underline">Ver agenda</Link>
              </div>
              {summary.upcoming.length === 0 ? (
                <p className="p-5 text-sm text-slate-400">No hay citas próximas.</p>
              ) : (
                <ul className="divide-y divide-slate-100 dark:divide-slate-800 mt-3">
                  {summary.upcoming.map(a => (
                    <li key={a.id} className="px-5 py-3 flex items-center gap-3">
                      <span className="w-24 shrink-0 text-xs text-slate-500">
                        <span className="flex items-center gap-1 font-bold text-slate-700 dark:text-slate-200 tabular-nums"><Clock size={12} aria-hidden="true" />{time(a.startsAt)}</span>
                        <span className="block">{dayLabel(a.startsAt)}</span>
                      </span>
                      <span className="flex-1 min-w-0">
                        <Link to={`/app/pacientes/${a.patient.id}`} className="block font-semibold text-slate-800 dark:text-white truncate hover:text-primary">{a.patient.name}</Link>
                        <span className="block text-xs text-slate-400 truncate">{a.practitioner?.name ?? 'Sin asignar'}{a.reason ? ` · ${a.reason}` : ''}</span>
                      </span>
                      <AppointmentStatusBadge status={a.status} />
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </div>
        </>
      )}
    </div>
  );
}
