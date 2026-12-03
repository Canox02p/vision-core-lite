import { addMinutes, format, startOfDay } from 'date-fns';
import {
  DEFAULT_DURATION_MINUTES,
  MAX_DURATION_MINUTES,
  MAX_NOTES_LENGTH,
  MAX_REASON_LENGTH,
  MIN_DURATION_MINUTES,
  PAST_SCHEDULING_GRACE_MINUTES,
  type Appointment,
  type CreateAppointmentInput,
  type UpdateAppointmentInput,
} from './appointment';

/** Valores del formulario tal como los capturan los inputs (fecha/hora LOCAL). */
export interface AppointmentFormValues {
  patientId: string;
  /** yyyy-MM-dd */
  date: string;
  /** HH:mm */
  time: string;
  durationMinutes: number;
  /** '' = sin asignar */
  practitionerId: string;
  reason: string;
  notes: string;
}

export type AppointmentFormErrors = Partial<Record<keyof AppointmentFormValues, string>>;

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const TIME_RE = /^\d{2}:\d{2}$/;

/**
 * Interpreta fecha + hora del input como hora local del navegador. Se
 * construye con componentes numéricos para no depender del parseo de cadenas.
 */
export function toLocalDateTime(date: string, time: string): Date | null {
  if (!DATE_RE.test(date) || !TIME_RE.test(time)) return null;
  const [y, m, d] = date.split('-').map(Number);
  const [hh, mm] = time.split(':').map(Number);
  const result = new Date(y, m - 1, d, hh, mm, 0, 0);
  return Number.isNaN(result.getTime()) ? null : result;
}

/** Siguiente cuarto de hora a partir de `now` (para proponer una hora razonable). */
function nextQuarterHour(now: Date): Date {
  const next = new Date(now);
  next.setSeconds(0, 0);
  const remainder = next.getMinutes() % 15;
  return addMinutes(next, remainder === 0 ? 15 : 15 - remainder);
}

/**
 * Valores iniciales para una cita nueva. Si el día sugerido es hoy (o pasado)
 * propone el siguiente cuarto de hora; en días futuros, las 9:00.
 */
export function emptyFormValues(
  options: { day?: Date; patientId?: string; now?: Date; durationMinutes?: number } = {},
): AppointmentFormValues {
  const now = options.now ?? new Date();
  const today = startOfDay(now);
  // Con hora explícita (clic en el calendario) se respeta tal cual si es futura.
  const exact = options.day && (options.day.getHours() !== 0 || options.day.getMinutes() !== 0) && options.day > now ? options.day : null;
  const day = options.day && startOfDay(options.day) > today ? startOfDay(options.day) : null;
  const start = exact ?? (day ? new Date(day.getFullYear(), day.getMonth(), day.getDate(), 9, 0) : nextQuarterHour(now));
  return {
    patientId: options.patientId ?? '',
    date: format(start, 'yyyy-MM-dd'),
    time: format(start, 'HH:mm'),
    durationMinutes: options.durationMinutes ?? DEFAULT_DURATION_MINUTES,
    practitionerId: '',
    reason: '',
    notes: '',
  };
}

export function formValuesFromAppointment(appointment: Appointment): AppointmentFormValues {
  const start = new Date(appointment.startsAt);
  return {
    patientId: appointment.patient.id,
    date: format(start, 'yyyy-MM-dd'),
    time: format(start, 'HH:mm'),
    durationMinutes: appointment.durationMinutes,
    practitionerId: appointment.practitioner?.id ?? '',
    reason: appointment.reason ?? '',
    notes: appointment.notes ?? '',
  };
}

/** ¿Cambió el horario respecto a la cita original? (minuto a minuto). */
export function hasScheduleChanged(values: AppointmentFormValues, original: Appointment): boolean {
  const initial = formValuesFromAppointment(original);
  return values.date !== initial.date
    || values.time !== initial.time
    || values.durationMinutes !== initial.durationMinutes;
}

export function hasPractitionerChanged(values: AppointmentFormValues, original: Appointment): boolean {
  return (values.practitionerId || null) !== (original.practitioner?.id ?? null);
}

/**
 * Validación local que anticipa las reglas del backend (no las sustituye).
 * `checkPast` se desactiva al editar sin mover el horario.
 */
export function validateAppointmentForm(
  values: AppointmentFormValues,
  { now = new Date(), checkPast = true }: { now?: Date; checkPast?: boolean } = {},
): AppointmentFormErrors {
  const errors: AppointmentFormErrors = {};
  if (!values.patientId) errors.patientId = 'Selecciona un paciente';

  if (!DATE_RE.test(values.date)) errors.date = 'Indica la fecha';
  if (!TIME_RE.test(values.time)) errors.time = 'Indica la hora';

  const start = toLocalDateTime(values.date, values.time);
  if (start && checkPast && start.getTime() < now.getTime() - PAST_SCHEDULING_GRACE_MINUTES * 60_000) {
    errors.time = 'No se puede agendar una cita en el pasado';
  }

  if (
    !Number.isFinite(values.durationMinutes)
    || values.durationMinutes < MIN_DURATION_MINUTES
    || values.durationMinutes > MAX_DURATION_MINUTES
  ) {
    errors.durationMinutes = `La duración debe estar entre ${MIN_DURATION_MINUTES} min y ${MAX_DURATION_MINUTES / 60} h`;
  }

  if (values.reason.trim().length > MAX_REASON_LENGTH) {
    errors.reason = `Máximo ${MAX_REASON_LENGTH} caracteres`;
  }
  if (values.notes.trim().length > MAX_NOTES_LENGTH) {
    errors.notes = `Máximo ${MAX_NOTES_LENGTH} caracteres`;
  }
  return errors;
}

const textOrNull = (value: string): string | null => {
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
};

export function buildCreateInput(values: AppointmentFormValues): CreateAppointmentInput {
  const start = toLocalDateTime(values.date, values.time);
  if (!start) throw new Error('Fecha u hora inválida');
  return {
    patientId: values.patientId,
    practitionerId: values.practitionerId || null,
    startsAt: start.toISOString(),
    durationMinutes: values.durationMinutes,
    reason: textOrNull(values.reason),
    notes: textOrNull(values.notes),
  };
}

/**
 * PATCH parcial: solo envía horario/profesional si cambiaron (reprogramar
 * regresa la cita a SCHEDULED en el backend, así que no lo disparamos de más).
 */
export function buildUpdateInput(values: AppointmentFormValues, original: Appointment): UpdateAppointmentInput {
  const input: UpdateAppointmentInput = {
    reason: textOrNull(values.reason),
    notes: textOrNull(values.notes),
  };
  if (hasScheduleChanged(values, original)) {
    const start = toLocalDateTime(values.date, values.time);
    if (!start) throw new Error('Fecha u hora inválida');
    input.startsAt = start.toISOString();
    input.durationMinutes = values.durationMinutes;
  }
  if (hasPractitionerChanged(values, original)) {
    input.practitionerId = values.practitionerId || null;
  }
  return input;
}
