import { useCallback, useRef, useState, type ReactNode } from 'react';
import { useToast } from '@/context/ToastContext';
import { ConfirmDialog } from '@/components/common/ConfirmDialog';
import { describeApiError, isFailure } from '@/modules/shared/domain/api-error';
import type { Appointment, Practitioner } from '../domain/appointment';
import { ACTION_COMMAND, type AppointmentAction } from '../domain/appointment-status';
import { buildCreateInput, buildUpdateInput } from '../domain/appointment-form';
import { formatShortDateTime } from '../domain/agenda-range';
import type { AppointmentRepository, PatientDirectory, PatientOption } from '../domain/appointment.repository';
import type { UseAppointmentsResult } from '../application/useAppointments';
import { AppointmentFormModal } from './AppointmentFormModal';
import { CancelAppointmentModal } from './CancelAppointmentModal';

type Controller = Pick<UseAppointmentsResult, 'create' | 'update' | 'changeStatus' | 'cancel'>;

interface Options {
  controller: Controller;
  practitioners?: Practitioner[];
  practitionersLoading?: boolean;
  repository?: AppointmentRepository;
  patientDirectory?: PatientDirectory;
  /** Paciente fijo para las citas nuevas (perfil del paciente). */
  initialPatient?: PatientOption | null;
  lockPatient?: boolean;
}

type FormState = { mode: 'create'; day?: Date } | { mode: 'edit'; appointment: Appointment };
type FinalAction = 'complete' | 'no_show';

const SUCCESS: Record<'confirm' | FinalAction, string> = {
  confirm: 'Cita confirmada',
  complete: 'Cita marcada como atendida',
  no_show: 'Cita marcada como "No asistió"',
};

/**
 * Orquesta los diálogos de la agenda (crear/editar, cancelar, confirmar estados
 * finales) y sus avisos. Lo comparten la Agenda y el perfil del paciente.
 */
export function useAppointmentWorkflow({
  controller,
  practitioners,
  practitionersLoading,
  repository,
  patientDirectory,
  initialPatient,
  lockPatient,
}: Options): {
  openCreate: (day?: Date) => void;
  handleAction: (action: AppointmentAction, appointment: Appointment) => void;
  dialogs: ReactNode;
} {
  const { toast } = useToast();
  const [form, setForm] = useState<FormState | null>(null);
  const [cancelling, setCancelling] = useState<Appointment | null>(null);
  const [finalizing, setFinalizing] = useState<{ appointment: Appointment; action: FinalAction } | null>(null);
  const [finalizingLoading, setFinalizingLoading] = useState(false);

  // Conserva el último estado para que el contenido no cambie durante la animación de salida.
  const lastForm = useRef<FormState>({ mode: 'create' });
  if (form) lastForm.current = form;
  const shownForm = form ?? lastForm.current;
  const lastFinalizing = useRef<{ appointment: Appointment; action: FinalAction } | null>(null);
  if (finalizing) lastFinalizing.current = finalizing;
  const shownFinalizing = finalizing ?? lastFinalizing.current;

  const runStatus = useCallback(async (appointment: Appointment, action: 'confirm' | FinalAction) => {
    const command = ACTION_COMMAND[action];
    if (!command) return false;
    const result = await controller.changeStatus(appointment.id, command);
    if (isFailure(result)) {
      toast.error(describeApiError(result.error));
      return false;
    }
    toast.success(SUCCESS[action]);
    return true;
  }, [controller, toast]);

  const handleAction = useCallback((action: AppointmentAction, appointment: Appointment) => {
    switch (action) {
      case 'edit':
        setForm({ mode: 'edit', appointment });
        break;
      case 'cancel':
        setCancelling(appointment);
        break;
      case 'confirm':
        void runStatus(appointment, 'confirm');
        break;
      case 'complete':
      case 'no_show':
        setFinalizing({ appointment, action });
        break;
    }
  }, [runStatus]);

  const openCreate = useCallback((day?: Date) => setForm({ mode: 'create', day }), []);

  const confirmFinal = async () => {
    if (!finalizing) return;
    setFinalizingLoading(true);
    await runStatus(finalizing.appointment, finalizing.action);
    setFinalizingLoading(false);
    setFinalizing(null);
  };

  const editing = shownForm.mode === 'edit' ? shownForm.appointment : null;
  const fin = shownFinalizing;
  const finWhen = fin ? `${fin.appointment.patient.name} · ${formatShortDateTime(fin.appointment.startsAt)}` : '';

  const dialogs = (
    <>
      <AppointmentFormModal
        isOpen={!!form}
        onClose={() => setForm(null)}
        mode={shownForm.mode}
        appointment={editing}
        initialPatient={initialPatient}
        lockPatient={lockPatient}
        defaultDay={shownForm.mode === 'create' ? shownForm.day : undefined}
        practitioners={practitioners}
        practitionersLoading={practitionersLoading}
        repository={repository}
        patientDirectory={patientDirectory}
        onSubmit={values =>
          editing ? controller.update(editing.id, buildUpdateInput(values, editing)) : controller.create(buildCreateInput(values))
        }
      />

      <CancelAppointmentModal
        appointment={cancelling}
        onClose={() => setCancelling(null)}
        onConfirm={reason => controller.cancel(cancelling!.id, reason)}
      />

      <ConfirmDialog
        isOpen={!!finalizing}
        title={fin?.action === 'no_show' ? '¿Marcar como "No asistió"?' : '¿Marcar la cita como atendida?'}
        description={
          fin
            ? `${finWhen}. ${fin.action === 'no_show' ? 'La cita quedará registrada como inasistencia.' : 'La cita quedará registrada como atendida.'} Esta acción no se puede deshacer.`
            : undefined
        }
        confirmLabel={fin?.action === 'no_show' ? 'Sí, no asistió' : 'Sí, fue atendida'}
        tone={fin?.action === 'no_show' ? 'danger' : 'primary'}
        loading={finalizingLoading}
        onConfirm={confirmFinal}
        onClose={() => !finalizingLoading && setFinalizing(null)}
      />
    </>
  );

  return { openCreate, handleAction, dialogs };
}
