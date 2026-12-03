import { useEffect, useId, useMemo, useState, type FormEvent } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { CalendarPlus, CalendarClock, Loader2, Info } from 'lucide-react';
import { format, addMinutes } from 'date-fns';
import { cn } from '@/lib/utils';
import { useToast } from '@/context/ToastContext';
import { SelectMenu } from '@/components/common/SelectMenu';
import { ModalShell } from '@/modules/shared/ui/ModalShell';
import { FormField, FormAlert, inputClass, inputErrorClass, describedBy } from '@/modules/shared/ui/form';
import { describeApiError, isFailure, type ActionResult } from '@/modules/shared/domain/api-error';
import {
  DURATION_OPTIONS,
  MAX_NOTES_LENGTH,
  MAX_REASON_LENGTH,
  isConflictCode,
  type Appointment,
  type Practitioner,
} from '../domain/appointment';
import {
  emptyFormValues,
  formValuesFromAppointment,
  hasPractitionerChanged,
  hasScheduleChanged,
  toLocalDateTime,
  validateAppointmentForm,
  type AppointmentFormErrors,
  type AppointmentFormValues,
} from '../domain/appointment-form';
import { formatDuration } from '../domain/agenda-range';
import { practitionerRoleLabel } from '../domain/appointment-status';
import type { AppointmentRepository, PatientDirectory, PatientOption } from '../domain/appointment.repository';
import { useEligiblePractitioners } from '../application/useEligiblePractitioners';
import { useAgendaConfig } from '../application/AgendaConfigContext';
import { useAppointmentCollaboration } from '../application/AppointmentCollaborationContext';
import { describeHours, hoursViolation } from '../domain/business-hours';
import { PatientPicker } from './PatientPicker';

export interface AppointmentFormModalProps {
  isOpen: boolean;
  onClose: () => void;
  mode: 'create' | 'edit';
  /** Cita a editar (modo edit). */
  appointment?: Appointment | null;
  /** Paciente preseleccionado (p. ej. desde su perfil). */
  initialPatient?: PatientOption | null;
  /** Impide cambiar el paciente (siempre bloqueado al editar). */
  lockPatient?: boolean;
  /** Día sugerido para una cita nueva (el que se ve en la agenda). */
  defaultDay?: Date;
  /** Si no se pasan, el modal los carga al abrirse. */
  practitioners?: Practitioner[];
  practitionersLoading?: boolean;
  onSubmit: (values: AppointmentFormValues) => Promise<ActionResult<Appointment>>;
  repository?: AppointmentRepository;
  patientDirectory?: PatientDirectory;
}

const FIELD_ORDER: (keyof AppointmentFormValues)[] = ['patientId', 'date', 'time', 'durationMinutes', 'reason', 'notes'];

export function AppointmentFormModal({
  isOpen,
  onClose,
  mode,
  appointment,
  initialPatient,
  lockPatient,
  defaultDay,
  practitioners: practitionersProp,
  practitionersLoading,
  onSubmit,
  repository,
  patientDirectory,
}: AppointmentFormModalProps) {
  const { toast } = useToast();
  const reduceMotion = useReducedMotion();
  const uid = useId();
  const ids = {
    patient: `${uid}-patient`,
    date: `${uid}-date`,
    time: `${uid}-time`,
    reason: `${uid}-reason`,
    notes: `${uid}-notes`,
  };
  const isEdit = mode === 'edit' && !!appointment;
  const config = useAgendaConfig();
  const collaboration = useAppointmentCollaboration();
  const editingId = isOpen && isEdit && appointment ? appointment.id : null;
  const otherEditors = editingId ? collaboration.editorsOf(editingId) : [];

  // Presencia: los demás ven que esta cita se está editando.
  useEffect(() => {
    if (!editingId) return;
    collaboration.setEditing(editingId);
    return () => collaboration.setEditing(null);
  }, [editingId, collaboration.setEditing]);

  const [values, setValues] = useState<AppointmentFormValues>(() => emptyFormValues());
  const [patient, setPatient] = useState<PatientOption | null>(null);
  const [errors, setErrors] = useState<AppointmentFormErrors>({});
  const [conflict, setConflict] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const ownPractitioners = useEligiblePractitioners(repository, { enabled: isOpen && practitionersProp === undefined });
  const practitioners = practitionersProp ?? ownPractitioners.practitioners;
  const loadingPractitioners = practitionersProp ? !!practitionersLoading : ownPractitioners.loading;

  // Reinicia el formulario cada vez que se abre.
  useEffect(() => {
    if (!isOpen) return;
    if (isEdit && appointment) {
      setValues(formValuesFromAppointment(appointment));
      setPatient({ ...appointment.patient });
    } else {
      setValues(emptyFormValues({ day: defaultDay, patientId: initialPatient?.id, durationMinutes: config.defaultDurationMinutes }));
      setPatient(initialPatient ?? null);
    }
    setErrors({});
    setConflict(null);
    setSubmitting(false);
  }, [isOpen, appointment?.id, initialPatient?.id]);

  const set = <K extends keyof AppointmentFormValues>(key: K, value: AppointmentFormValues[K]) => {
    setValues(prev => ({ ...prev, [key]: value }));
    setErrors(prev => (prev[key] ? { ...prev, [key]: undefined } : prev));
    if (key === 'date' || key === 'time' || key === 'durationMinutes' || key === 'practitionerId') setConflict(null);
  };

  const scheduleChanged = isEdit && appointment ? hasScheduleChanged(values, appointment) : true;
  const practitionerChanged = isEdit && appointment ? hasPractitionerChanged(values, appointment) : false;
  const willResetConfirmation = isEdit && appointment?.status === 'CONFIRMED' && (scheduleChanged || practitionerChanged);

  const start = toLocalDateTime(values.date, values.time);
  const end = start ? addMinutes(start, values.durationMinutes) : null;

  const durationChoices = useMemo(() => {
    const list: number[] = [...DURATION_OPTIONS];
    if (!list.includes(values.durationMinutes)) list.push(values.durationMinutes);
    return list.sort((a, b) => a - b);
  }, [values.durationMinutes]);

  const practitionerOptions = useMemo(() => {
    const opts = [{ value: '', label: 'Sin asignar' }];
    for (const p of practitioners) {
      const role = practitionerRoleLabel(p.role);
      opts.push({ value: p.id, label: role ? `${p.name} · ${role}` : p.name });
    }
    // La cita puede tener un profesional que ya no es elegible (p. ej. inactivo).
    const current = appointment?.practitioner;
    if (isEdit && current && !opts.some(o => o.value === current.id)) {
      opts.push({ value: current.id, label: current.name });
    }
    return opts;
  }, [practitioners, appointment, isEdit]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    const nextErrors = validateAppointmentForm(values, { checkPast: !isEdit || scheduleChanged });
    setErrors(nextErrors);
    const firstInvalid = FIELD_ORDER.find(k => nextErrors[k]);
    if (firstInvalid) {
      const focusId: Partial<Record<keyof AppointmentFormValues, string>> = {
        patientId: ids.patient, date: ids.date, time: ids.time, reason: ids.reason, notes: ids.notes,
      };
      const target = focusId[firstInvalid];
      if (target) document.getElementById(target)?.focus();
      return;
    }

    setSubmitting(true);
    setConflict(null);
    const result = await onSubmit(values);
    setSubmitting(false);

    if (isFailure(result)) {
      if (isConflictCode(result.error.code)) {
        setConflict(result.error.message);
        return;
      }
      toast.error(describeApiError(result.error));
      return;
    }

    const resetToScheduled = isEdit && appointment?.status === 'CONFIRMED' && result.data.status === 'SCHEDULED';
    toast.success(
      !isEdit
        ? 'Cita agendada'
        : resetToScheduled
          ? 'Cita reprogramada; deberá confirmarse de nuevo'
          : 'Cita actualizada',
    );
    onClose();
  };

  return (
    <ModalShell
      isOpen={isOpen}
      onClose={onClose}
      busy={submitting}
      title={isEdit ? 'Editar cita' : 'Nueva cita'}
      subtitle={isEdit ? 'Cambia el horario, el profesional o los detalles.' : 'Agenda una cita para un paciente.'}
      icon={isEdit ? <CalendarClock size={20} /> : <CalendarPlus size={20} />}
    >
      <form onSubmit={handleSubmit} className="space-y-5" noValidate>
        {otherEditors.length > 0 && (
          <p role="status" className="text-xs font-semibold text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-800/40 rounded-xl px-4 py-2.5">
            {otherEditors.join(', ')} {otherEditors.length === 1 ? 'también está' : 'también están'} editando esta cita. Al guardar, gana el último cambio.
          </p>
        )}
        <FormField label="Paciente" htmlFor={ids.patient} required error={errors.patientId}>
          <PatientPicker
            id={ids.patient}
            value={patient}
            onChange={p => {
              setPatient(p);
              set('patientId', p?.id ?? '');
            }}
            locked={isEdit || lockPatient}
            active={isOpen}
            error={errors.patientId}
            directory={patientDirectory}
          />
        </FormField>

        <div className="grid sm:grid-cols-2 gap-4">
          <FormField label="Fecha" htmlFor={ids.date} required error={errors.date}>
            <input
              id={ids.date}
              data-autofocus
              type="date"
              value={values.date}
              min={isEdit ? undefined : format(new Date(), 'yyyy-MM-dd')}
              onChange={e => set('date', e.target.value)}
              className={cn(inputClass, errors.date && inputErrorClass)}
              required
              {...describedBy(ids.date, { error: errors.date })}
            />
          </FormField>
          <FormField label="Hora" htmlFor={ids.time} required error={errors.time}>
            <input
              id={ids.time}
              type="time"
              step={300}
              value={values.time}
              onChange={e => set('time', e.target.value)}
              className={cn(inputClass, errors.time && inputErrorClass)}
              required
              {...describedBy(ids.time, { error: errors.time })}
            />
          </FormField>
        </div>

        <FormField label="Duración" asGroup error={errors.durationMinutes}>
          <div className="flex flex-wrap gap-2">
            {durationChoices.map(minutes => (
              <label key={minutes} className="relative">
                <input
                  type="radio"
                  name={`${uid}-duration`}
                  value={minutes}
                  checked={values.durationMinutes === minutes}
                  onChange={() => set('durationMinutes', minutes)}
                  className="peer sr-only"
                />
                <span
                  className={cn(
                    'inline-flex items-center px-4 py-2.5 rounded-xl border text-sm font-semibold cursor-pointer transition-colors select-none',
                    'border-slate-100 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800',
                    'peer-checked:bg-primary/10 peer-checked:text-primary peer-checked:border-primary/30',
                    'peer-focus-visible:ring-4 peer-focus-visible:ring-primary/20',
                  )}
                >
                  {formatDuration(minutes)}
                </span>
              </label>
            ))}
          </div>
          {start && end && (
            <p className="text-[11px] text-slate-400 ml-1" aria-live="polite">
              De {format(start, 'HH:mm')} a {format(end, 'HH:mm')}
              {!hoursViolation(start, end, config.businessHours) && describeHours(start, config.businessHours) && <> · {describeHours(start, config.businessHours)}</>}
            </p>
          )}
          {start && end && hoursViolation(start, end, config.businessHours) && (
            <p className="text-[11px] font-semibold text-amber-600 dark:text-amber-400 ml-1" role="status">
              {hoursViolation(start, end, config.businessHours)}
            </p>
          )}
        </FormField>

        <FormField label="Profesional">
          <SelectMenu
            ariaLabel="Profesional que atiende"
            menuAlign="left"
            className={cn(inputClass, 'justify-between font-normal')}
            value={values.practitionerId}
            disabled={loadingPractitioners}
            onChange={v => set('practitionerId', v)}
            options={loadingPractitioners ? [{ value: values.practitionerId, label: 'Cargando profesionales…' }] : practitionerOptions}
          />
        </FormField>

        <FormField label="Motivo" htmlFor={ids.reason} error={errors.reason}>
          <input
            id={ids.reason}
            type="text"
            value={values.reason}
            maxLength={MAX_REASON_LENGTH}
            placeholder="Examen de la vista, entrega de lentes, revisión…"
            onChange={e => set('reason', e.target.value)}
            className={cn(inputClass, errors.reason && inputErrorClass)}
            {...describedBy(ids.reason, { error: errors.reason })}
          />
        </FormField>

        <FormField label="Notas" htmlFor={ids.notes} error={errors.notes}>
          <textarea
            id={ids.notes}
            value={values.notes}
            maxLength={MAX_NOTES_LENGTH}
            placeholder="Indicaciones internas para el equipo…"
            onChange={e => set('notes', e.target.value)}
            className={cn(inputClass, 'h-24 resize-none', errors.notes && inputErrorClass)}
            {...describedBy(ids.notes, { error: errors.notes })}
          />
        </FormField>

        {willResetConfirmation && (
          <div className="flex items-start gap-2 px-4 py-3 rounded-2xl bg-amber-50 dark:bg-amber-900/10 border border-amber-200 dark:border-amber-800/30">
            <Info size={16} className="text-amber-500 flex-shrink-0 mt-0.5" aria-hidden="true" />
            <p className="text-sm text-amber-700 dark:text-amber-300">
              Al cambiar el horario o el profesional, la cita volverá a <strong>Agendada</strong> y deberá confirmarse de nuevo.
            </p>
          </div>
        )}

        {conflict && <FormAlert message={conflict} />}

        <div className="flex gap-4 pt-2">
          <button
            type="button"
            onClick={onClose}
            disabled={submitting}
            className="flex-1 py-4 bg-slate-100 dark:bg-slate-900 text-slate-500 font-bold rounded-2xl hover:bg-slate-200 dark:hover:bg-slate-800 transition-colors disabled:opacity-50"
          >
            Cancelar
          </button>
          <motion.button
            type="submit"
            disabled={submitting}
            whileHover={{ scale: submitting || reduceMotion ? 1 : 1.02 }}
            whileTap={{ scale: submitting || reduceMotion ? 1 : 0.98 }}
            className="flex-1 py-4 bg-primary text-white font-bold rounded-2xl shadow-xl shadow-primary/25 transition-all disabled:opacity-60 flex items-center justify-center gap-2"
          >
            {submitting
              ? (<><Loader2 size={18} className="animate-spin" aria-hidden="true" /> Guardando…</>)
              : isEdit ? 'Guardar cambios' : 'Agendar cita'}
          </motion.button>
        </div>
      </form>
    </ModalShell>
  );
}
