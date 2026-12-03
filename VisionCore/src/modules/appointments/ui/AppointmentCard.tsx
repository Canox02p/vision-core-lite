import { useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { Check, CheckCheck, UserX, Pencil, XCircle, Stethoscope, Loader2, MessageSquareText, BellRing, PencilLine } from 'lucide-react';
import { isSameDay } from 'date-fns';
import { useToast } from '@/context/ToastContext';
import { useAppointmentCollaboration } from '../application/AppointmentCollaborationContext';
import type { LucideIcon } from 'lucide-react';
import { cn } from '@/lib/utils';
import { isActiveStatus, type Appointment } from '../domain/appointment';
import {
  ACTION_LABELS,
  STATUS_META,
  getActionAvailability,
  type AppointmentAction,
} from '../domain/appointment-status';
import { formatDuration, formatShortDateTime, formatTime } from '../domain/agenda-range';
import { AppointmentStatusBadge } from './AppointmentStatusBadge';

interface Props {
  appointment: Appointment;
  now: Date;
  onAction: (action: AppointmentAction, appointment: Appointment) => void;
  /** Hay una acción en curso para esta cita. */
  pending?: boolean;
  /** En el perfil del paciente no hace falta repetir su nombre. */
  showPatient?: boolean;
  /** Muestra la fecha además de la hora (listas que no se agrupan por día). */
  showDate?: boolean;
  /** Indicador opcional (p. ej. sincronización con Odoo). */
  extra?: ReactNode;
}

const ACTION_ICONS: Record<AppointmentAction, LucideIcon> = {
  confirm: Check,
  complete: CheckCheck,
  no_show: UserX,
  edit: Pencil,
  cancel: XCircle,
};

const TRANSITIONS: AppointmentAction[] = ['confirm', 'complete', 'no_show'];

/** Fila de la agenda: horario, paciente, profesional, motivo, estado y acciones permitidas. */
export function AppointmentCard({ appointment: a, now, onAction, pending, showPatient = true, showDate, extra }: Props) {
  const collaboration = useAppointmentCollaboration();
  const { toast } = useToast();
  const [announcing, setAnnouncing] = useState(false);
  const editors = collaboration.editorsOf(a.id);
  const canAnnounce = collaboration.available
    && (a.status === 'SCHEDULED' || a.status === 'CONFIRMED')
    && isSameDay(new Date(a.startsAt), now);
  const announce = async () => {
    setAnnouncing(true);
    const result = await collaboration.announceArrival(a.id);
    setAnnouncing(false);
    if (result.ok) toast.success(`Se avisó a consultorio que llegó ${a.patient.name}`);
    else toast.error(result.message ?? 'No se pudo enviar el aviso');
  };
  const meta = STATUS_META[a.status];
  const start = new Date(a.startsAt).getTime();
  const end = new Date(a.endsAt).getTime();
  const inProgress = isActiveStatus(a.status) && now.getTime() >= start && now.getTime() < end;
  const availability = getActionAvailability(a, now);
  const transitions = availability.filter(x => TRANSITIONS.includes(x.action));
  const manage = availability.filter(x => !TRANSITIONS.includes(x.action));
  const muted = a.status === 'CANCELLED' || a.status === 'NO_SHOW';

  return (
    <li className="relative flex flex-col md:flex-row md:items-start gap-3 md:gap-4 p-4 md:px-5 hover:bg-slate-50 dark:hover:bg-slate-800/30 transition-colors">
      <div className="flex md:block items-baseline gap-2 md:w-24 flex-shrink-0">
        {showDate ? (
          <p className="text-sm font-black text-slate-800 dark:text-white whitespace-nowrap">{formatShortDateTime(a.startsAt)}</p>
        ) : (
          <p className={cn('text-base font-black text-slate-800 dark:text-white font-mono tracking-tight', muted && 'line-through decoration-slate-300 dark:decoration-slate-600 text-slate-400 dark:text-slate-500')}>
            {formatTime(a.startsAt)}
          </p>
        )}
        <p className="text-xs text-slate-400 font-medium whitespace-nowrap">
          {showDate ? `hasta ${formatTime(a.endsAt)}` : `– ${formatTime(a.endsAt)}`} · {formatDuration(a.durationMinutes)}
        </p>
      </div>

      <span className={cn('hidden md:block w-1 self-stretch rounded-full flex-shrink-0', meta.accentClass, muted && 'opacity-40')} aria-hidden="true" />

      <div className="flex-1 min-w-0 space-y-1">
        <div className="flex flex-wrap items-center gap-2">
          {showPatient && (
            <Link
              to={`/app/pacientes/${a.patient.id}`}
              className="font-bold text-slate-800 dark:text-white hover:text-primary transition-colors truncate rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/30"
            >
              {a.patient.name}
            </Link>
          )}
          <AppointmentStatusBadge status={a.status} />
          {inProgress && (
            <span className="inline-flex items-center gap-1.5 text-[10px] font-black uppercase tracking-widest text-primary">
              <span className="w-1.5 h-1.5 rounded-full bg-primary animate-pulse" aria-hidden="true" /> En curso
            </span>
          )}
          {extra}
        </div>

        <p className="text-sm text-slate-500 dark:text-slate-400 flex flex-wrap items-center gap-x-3 gap-y-0.5">
          <span className="inline-flex items-center gap-1.5">
            <Stethoscope size={13} className="text-slate-400" aria-hidden="true" />
            {a.practitioner ? a.practitioner.name : <span className="italic text-slate-400">Sin asignar</span>}
          </span>
          {a.reason && <span className="truncate">· {a.reason}</span>}
        </p>

        {a.notes && (
          <p className="text-xs text-slate-400 flex items-start gap-1.5 line-clamp-2">
            <MessageSquareText size={12} className="mt-0.5 flex-shrink-0" aria-hidden="true" />
            <span>{a.notes}</span>
          </p>
        )}

        {editors.length > 0 && (
          <p className="text-xs font-semibold text-amber-600 dark:text-amber-400 flex items-center gap-1.5" role="status">
            <PencilLine size={12} aria-hidden="true" /> {editors.join(', ')} {editors.length === 1 ? 'está' : 'están'} editando esta cita
          </p>
        )}

        {a.status === 'CANCELLED' && a.cancelReason && (
          <p className="text-xs text-slate-500 dark:text-slate-400 italic border-l-2 border-red-200 dark:border-red-900/50 pl-3">
            “{a.cancelReason}”
          </p>
        )}
      </div>

      {availability.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5 md:justify-end md:max-w-[22rem]">
          {pending && (
            <span role="status" className="inline-flex mr-1">
              <Loader2 size={16} className="animate-spin text-primary" aria-hidden="true" />
              <span className="sr-only">Procesando…</span>
            </span>
          )}
          {canAnnounce && (
            <button
              type="button"
              onClick={() => void announce()}
              disabled={announcing}
              title="Avisar a consultorio que el paciente llegó"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold border border-emerald-200 dark:border-emerald-800/40 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-50 dark:hover:bg-emerald-900/20 disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-300"
            >
              {announcing ? <Loader2 size={14} className="animate-spin" aria-hidden="true" /> : <BellRing size={14} aria-hidden="true" />}
              Llegó
            </button>
          )}
          {transitions.map(({ action, enabled, reason }) => {
            const Icon = ACTION_ICONS[action];
            return (
              <button
                key={action}
                type="button"
                aria-disabled={!enabled || pending || undefined}
                title={reason}
                onClick={() => {
                  if (enabled && !pending) onAction(action, a);
                }}
                className={cn(
                  'inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold border transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/30',
                  enabled && !pending
                    ? action === 'no_show'
                      ? 'border-amber-200 dark:border-amber-800/40 text-amber-700 dark:text-amber-300 hover:bg-amber-50 dark:hover:bg-amber-900/20'
                      : 'border-primary/20 text-primary hover:bg-primary/10'
                    : 'border-slate-100 dark:border-slate-800 text-slate-300 dark:text-slate-600 cursor-not-allowed',
                )}
              >
                <Icon size={14} aria-hidden="true" />
                {ACTION_LABELS[action]}
                {!enabled && reason && <span className="sr-only">. {reason}</span>}
              </button>
            );
          })}
          {manage.map(({ action }) => {
            const Icon = ACTION_ICONS[action];
            const label = action === 'cancel' ? 'Cancelar cita' : 'Editar cita';
            return (
              <button
                key={action}
                type="button"
                aria-label={`${label} de ${a.patient.name}`}
                title={label}
                aria-disabled={pending || undefined}
                onClick={() => {
                  if (!pending) onAction(action, a);
                }}
                className={cn(
                  'p-2 rounded-xl transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/30',
                  pending
                    ? 'text-slate-300 dark:text-slate-600 cursor-not-allowed'
                    : action === 'cancel'
                      ? 'text-slate-400 hover:text-red-500 hover:bg-red-50 dark:hover:bg-red-900/20'
                      : 'text-slate-400 hover:text-primary hover:bg-primary/5',
                )}
              >
                <Icon size={16} aria-hidden="true" />
              </button>
            );
          })}
        </div>
      )}
    </li>
  );
}
