import { Link } from 'react-router-dom';
import { CalendarDays, CalendarPlus, RefreshCw, ArrowRight } from 'lucide-react';
import { Skeleton } from '@/components/common/Skeleton';
import { describeApiError } from '@/modules/shared/domain/api-error';
import type { AppointmentRepository, PatientOption } from '../domain/appointment.repository';
import type { UseAppointmentsResult } from '../application/useAppointments';
import { UPCOMING_WINDOW_DAYS } from '../application/usePatientUpcomingAppointments';
import { AppointmentCard } from './AppointmentCard';
import { useAppointmentWorkflow } from './useAppointmentWorkflow';
import { useNow } from './useNow';

interface Props {
  patient: PatientOption;
  /** Resultado de `usePatientUpcomingAppointments` (vive en la vista para mostrar el conteo). */
  controller: UseAppointmentsResult;
  repository?: AppointmentRepository;
}

/** Próximas citas del paciente con acceso directo a "Agendar cita" (paciente preseleccionado). */
export function PatientAppointmentsPanel({ patient, controller, repository }: Props) {
  const now = useNow();
  const workflow = useAppointmentWorkflow({ controller, repository, initialPatient: patient, lockPatient: true });

  const count = controller.appointments.length;

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h3 className="font-bold text-slate-800 dark:text-white">Próximas citas</h3>
          <p className="text-xs text-slate-400">Agendadas y confirmadas en los próximos {UPCOMING_WINDOW_DAYS} días.</p>
        </div>
        <div className="flex items-center gap-2">
          <Link
            to="/app/agenda"
            className="px-3 py-2 text-sm font-bold text-slate-500 dark:text-slate-400 hover:text-primary rounded-xl transition-colors inline-flex items-center gap-1.5"
          >
            Ver agenda <ArrowRight size={14} aria-hidden="true" />
          </Link>
          <button
            type="button"
            onClick={() => workflow.openCreate()}
            className="bg-primary text-white px-4 py-2 rounded-xl font-bold flex items-center gap-2 shadow-lg shadow-primary/20 hover:scale-105 active:scale-95 transition-transform text-sm"
          >
            <CalendarPlus size={16} aria-hidden="true" /> Agendar cita
          </button>
        </div>
      </div>

      {controller.loading ? (
        <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-100 dark:border-slate-800 p-5 space-y-4" aria-busy="true">
          <span className="sr-only" role="status">Cargando citas…</span>
          {[0, 1].map(i => (
            <div key={i} className="flex items-start gap-4">
              <Skeleton className="h-10 w-28 rounded-xl" />
              <div className="flex-1 space-y-2">
                <Skeleton className="h-4 w-1/3 rounded-lg" />
                <Skeleton className="h-3 w-1/2 rounded-lg" />
              </div>
            </div>
          ))}
        </div>
      ) : controller.error && count === 0 ? (
        <div role="alert" className="flex items-center justify-between gap-4 bg-red-50 dark:bg-red-900/10 border border-red-200 dark:border-red-800/30 rounded-2xl px-5 py-4">
          <p className="text-sm text-red-600 dark:text-red-400 font-medium">{describeApiError(controller.error)}</p>
          <button
            type="button"
            onClick={() => controller.reload()}
            className="flex items-center gap-2 text-xs font-bold text-red-600 dark:text-red-400 hover:underline flex-shrink-0"
          >
            <RefreshCw size={13} aria-hidden="true" /> Reintentar
          </button>
        </div>
      ) : count === 0 ? (
        <div className="bg-white dark:bg-slate-900 p-12 rounded-3xl border border-dashed border-slate-200 dark:border-slate-800 text-center">
          <div className="w-14 h-14 rounded-full bg-slate-50 dark:bg-slate-800/50 flex items-center justify-center mx-auto mb-4 text-slate-300">
            <CalendarDays size={22} aria-hidden="true" />
          </div>
          <h4 className="font-bold text-slate-800 dark:text-white mb-1">Sin citas próximas</h4>
          <p className="text-sm text-slate-500 max-w-sm mx-auto">Este paciente no tiene citas agendadas en los próximos {UPCOMING_WINDOW_DAYS} días.</p>
          <button
            type="button"
            onClick={() => workflow.openCreate()}
            className="mt-4 inline-flex items-center gap-2 px-5 py-2.5 bg-primary text-white font-bold rounded-xl shadow-lg shadow-primary/20 hover:scale-105 transition-transform"
          >
            <CalendarPlus size={16} aria-hidden="true" /> Agendar cita
          </button>
        </div>
      ) : (
        <ul className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-100 dark:border-slate-800 shadow-sm overflow-hidden divide-y divide-slate-100 dark:divide-slate-800">
          {controller.appointments.map(a => (
            <AppointmentCard
              key={a.id}
              appointment={a}
              now={now}
              showPatient={false}
              showDate
              pending={controller.pendingIds.has(a.id)}
              onAction={workflow.handleAction}
            />
          ))}
        </ul>
      )}

      {workflow.dialogs}
    </div>
  );
}
