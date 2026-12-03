import { Link } from 'react-router-dom';
import { AlertTriangle, BellRing, CalendarPlus, Clock, Phone } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Skeleton } from '@/components/common/Skeleton';
import { describeApiError, type ApiError } from '@/modules/shared/domain/api-error';
import { describeDue, type FollowUp } from '../domain/follow-up';

interface Props {
  followUps: FollowUp[];
  loading: boolean;
  error: ApiError | null;
  /** La app decide cómo agendar (este módulo no conoce la agenda). */
  onSchedule: (patient: FollowUp['patient']) => void;
}

const shortDate = (iso: string) => new Date(iso).toLocaleDateString('es-MX', { day: '2-digit', month: 'short', year: 'numeric' });

export function FollowUpList({ followUps, loading, error, onSchedule }: Props) {
  if (loading) return <div className="space-y-3">{[0, 1, 2].map(i => <Skeleton key={i} className="h-16 rounded-2xl" />)}</div>;
  if (error) return <p className="text-sm text-red-600 dark:text-red-400 font-medium">{describeApiError(error)}</p>;
  if (followUps.length === 0) {
    return (
      <div className="p-10 text-center text-slate-400 bg-white dark:bg-slate-900 rounded-3xl border border-slate-100 dark:border-slate-800">
        <BellRing className="mx-auto mb-2" aria-hidden="true" /> No hay revisiones pendientes en este periodo.
      </div>
    );
  }
  return (
    <ul className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-100 dark:border-slate-800 shadow-sm divide-y divide-slate-100 dark:divide-slate-800 overflow-hidden">
      {followUps.map(f => {
        const overdue = f.status === 'OVERDUE';
        return (
          <li key={f.patient.id} className="flex flex-col sm:flex-row sm:items-center gap-3 px-5 py-4">
            <span className="sm:w-44 shrink-0">
              <span className={cn('inline-flex items-center gap-1.5 text-xs font-bold px-2.5 py-1 rounded-full',
                overdue ? 'bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-300' : 'bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-300')}>
                {overdue ? <AlertTriangle size={12} aria-hidden="true" /> : <Clock size={12} aria-hidden="true" />} {describeDue(f)}
              </span>
            </span>
            <div className="flex-1 min-w-0">
              <Link to={`/app/pacientes/${f.patient.id}`} className="font-bold text-slate-800 dark:text-white hover:text-primary">{f.patient.name}</Link>
              <p className="text-xs text-slate-400 flex flex-wrap gap-x-3">
                <span>Revisión sugerida: {shortDate(f.nextVisit)}</span>
                <span>Última consulta: {shortDate(f.lastConsultationAt)}</span>
                {f.patient.phone && <span className="inline-flex items-center gap-1"><Phone size={11} aria-hidden="true" />{f.patient.phone}</span>}
              </p>
            </div>
            <button type="button" onClick={() => onSchedule(f.patient)}
              className="bg-primary text-white px-4 py-2 rounded-xl font-bold text-sm inline-flex items-center gap-2 shadow-lg shadow-primary/20 w-fit">
              <CalendarPlus size={15} aria-hidden="true" /> Agendar
            </button>
          </li>
        );
      })}
    </ul>
  );
}
