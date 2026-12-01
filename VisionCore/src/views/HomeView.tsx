import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { addDays, startOfDay } from 'date-fns';
import { CalendarDays, Clock, Stethoscope, Users } from 'lucide-react';
import { Skeleton } from '@/components/common/Skeleton';
import { useAuth } from '@/modules/auth/application/AuthContext';
import { isClinical, ROLE_LABELS } from '@/modules/auth/domain/auth';
import { AppointmentStatusBadge, useAppointments } from '@/modules/appointments';

const formatTime = (iso: string) => new Date(iso).toLocaleTimeString('es-MX', { hour: '2-digit', minute: '2-digit' });

/** Inicio: citas de hoy y accesos directos. */
export function HomeView() {
  const { user, clinic } = useAuth();
  const range = useMemo(() => {
    const from = startOfDay(new Date());
    return { from: from.toISOString(), to: addDays(from, 1).toISOString() };
  }, []);
  const today = useAppointments(range);

  const shortcuts = [
    { to: '/app/agenda', label: 'Agenda', icon: CalendarDays, visible: true },
    { to: '/app/pacientes', label: 'Pacientes', icon: Users, visible: true },
    { to: '/app/consultas', label: 'Consultas', icon: Stethoscope, visible: isClinical(user?.role) },
  ];

  return (
    <div className="space-y-6">
      <header>
        <p className="text-sm text-slate-500 dark:text-slate-400">{clinic?.name}</p>
        <h1 className="text-2xl font-black text-slate-900 dark:text-white">Hola, {user?.name.split(' ')[0]}</h1>
        {user && <p className="text-xs text-slate-400">{ROLE_LABELS[user.role]}</p>}
      </header>

      <div className="grid gap-4 sm:grid-cols-3">
        {shortcuts.filter(s => s.visible).map(s => (
          <Link key={s.to} to={s.to} className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-100 dark:border-slate-800 shadow-sm p-5 flex items-center gap-3 hover:border-primary/40 transition-colors">
            <span className="w-10 h-10 rounded-xl bg-primary/10 text-primary flex items-center justify-center"><s.icon size={20} aria-hidden="true" /></span>
            <span className="font-bold text-slate-800 dark:text-white">{s.label}</span>
          </Link>
        ))}
      </div>

      <section aria-labelledby="today-heading" className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-100 dark:border-slate-800 shadow-sm">
        <h2 id="today-heading" className="px-5 pt-5 font-bold text-slate-800 dark:text-white">Citas de hoy</h2>
        {today.loading ? (
          <div className="p-5 space-y-3">{[0, 1, 2].map(i => <Skeleton key={i} className="h-10" />)}</div>
        ) : today.appointments.length === 0 ? (
          <p className="p-5 text-sm text-slate-400">No hay citas para hoy.</p>
        ) : (
          <ul className="divide-y divide-slate-100 dark:divide-slate-800 mt-3">
            {today.appointments.map(a => (
              <li key={a.id} className="px-5 py-3 flex items-center gap-4">
                <span className="text-sm font-mono text-slate-500 w-24 shrink-0 inline-flex items-center gap-1"><Clock size={13} aria-hidden="true" />{formatTime(a.startsAt)}</span>
                <Link to={`/app/pacientes/${a.patient.id}`} className="flex-1 min-w-0 font-semibold text-slate-800 dark:text-white truncate hover:text-primary">{a.patient.name}</Link>
                <span className="hidden sm:block text-xs text-slate-400 truncate">{a.practitioner?.name ?? 'Sin asignar'}</span>
                <AppointmentStatusBadge status={a.status} />
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
