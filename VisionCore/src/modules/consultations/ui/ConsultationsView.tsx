import { useState } from 'react';
import { Plus, Stethoscope } from 'lucide-react';
import { Skeleton } from '@/components/common/Skeleton';
import { describeApiError } from '@/modules/shared/domain/api-error';
import { useToast } from '@/context/ToastContext';
import { useConsultations } from '../application/useConsultations';
import { ConsultationCard } from './ConsultationCard';
import { ConsultationFormModal } from './ConsultationFormModal';

export function ConsultationsView() {
  const { consultations, loading, error, reload } = useConsultations(undefined);
  const [open, setOpen] = useState(false);
  const { toast } = useToast();

  return (
    <div className="space-y-6">
      <header className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-black text-slate-900 dark:text-white">Consultas</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">Últimas consultas registradas en la clínica.</p>
        </div>
        <button type="button" onClick={() => setOpen(true)}
          className="bg-primary text-white px-4 py-2.5 rounded-xl font-bold flex items-center gap-2 shadow-lg shadow-primary/20 hover:scale-105 active:scale-95 transition-transform">
          <Plus size={18} aria-hidden="true" /> Nueva consulta
        </button>
      </header>
      {loading ? (
        <div className="grid gap-4 md:grid-cols-2">{[0, 1, 2, 3].map(i => <Skeleton key={i} className="h-48 rounded-3xl" />)}</div>
      ) : error ? (
        <p className="text-sm text-red-600 dark:text-red-400 font-medium">{describeApiError(error)}</p>
      ) : consultations.length === 0 ? (
        <div className="p-10 text-center text-slate-400 bg-white dark:bg-slate-900 rounded-3xl border border-slate-100 dark:border-slate-800">
          <Stethoscope className="mx-auto mb-2" aria-hidden="true" /> Aún no hay consultas registradas.
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">{consultations.map(c => <ConsultationCard key={c.id} consultation={c} />)}</div>
      )}
      <ConsultationFormModal isOpen={open} onClose={() => setOpen(false)} onSaved={() => { toast.success('Consulta registrada'); reload(); }} />
    </div>
  );
}
