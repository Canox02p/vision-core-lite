import { useMemo, useState } from 'react';
import { BellRing } from 'lucide-react';
import { cn } from '@/lib/utils';
import { isSuccess } from '@/modules/shared/domain/api-error';
import { useAppointments, useAppointmentWorkflow, type PatientOption } from '@/modules/appointments';
import { useFollowUps } from '@/modules/follow-ups/application/useFollowUps';
import { FollowUpList } from '@/modules/follow-ups/ui/FollowUpList';

const HORIZONS = [
  { days: 7, label: '7 días' },
  { days: 30, label: '30 días' },
  { days: 90, label: '90 días' },
];

/**
 * Revisiones pendientes: pacientes cuya última consulta sugiere volver pronto y
 * que aún no tienen cita. Compone el módulo de revisiones con el de citas.
 */
export function FollowUpsPage() {
  const [days, setDays] = useState(30);
  const followUps = useFollowUps(days);
  const [patient, setPatient] = useState<PatientOption | null>(null);

  // Sin cargar lista: solo se usa para agendar. Al agendar, el paciente sale de pendientes.
  const appointments = useAppointments({ enabled: false });
  const controller = useMemo(() => ({
    ...appointments,
    create: async (input: Parameters<typeof appointments.create>[0]) => {
      const result = await appointments.create(input);
      if (isSuccess(result)) followUps.reload();
      return result;
    },
  }), [appointments, followUps]);
  const workflow = useAppointmentWorkflow({ controller, initialPatient: patient, lockPatient: true });

  return (
    <div className="space-y-6">
      <header className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-black text-slate-900 dark:text-white flex items-center gap-3">
            <BellRing size={24} className="text-primary" aria-hidden="true" /> Revisiones pendientes
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Pacientes con revisión sugerida en su última consulta y sin cita agendada.
          </p>
        </div>
        <div role="group" aria-label="Periodo" className="inline-flex p-1 rounded-xl bg-white dark:bg-slate-900 border border-slate-100 dark:border-slate-800 w-fit">
          {HORIZONS.map(h => (
            <button key={h.days} type="button" aria-pressed={days === h.days} onClick={() => setDays(h.days)}
              className={cn('px-4 py-2 rounded-lg text-sm font-bold transition-colors',
                days === h.days ? 'bg-primary text-white' : 'text-slate-500 hover:text-slate-700 dark:hover:text-slate-200')}>
              {h.label}
            </button>
          ))}
        </div>
      </header>

      <FollowUpList
        followUps={followUps.followUps}
        loading={followUps.loading}
        error={followUps.error}
        onSchedule={p => { setPatient({ id: p.id, name: p.name, phone: p.phone, email: p.email }); workflow.openCreate(); }}
      />
      {workflow.dialogs}
    </div>
  );
}
