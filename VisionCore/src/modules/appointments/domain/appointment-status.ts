import {
  EARLY_COMPLETION_MINUTES,
  type Appointment,
  type AppointmentStatus,
  type AppointmentStatusCommand,
} from './appointment';

/** Acciones que la UI ofrece sobre una cita. */
export type AppointmentAction = 'confirm' | 'complete' | 'no_show' | 'edit' | 'cancel';

export interface StatusMeta {
  label: string;
  /** Clases de la pastilla de estado (claro/oscuro). */
  badgeClass: string;
  /** Color sólido para el acento lateral / punto del estado. */
  accentClass: string;
}

export const STATUS_META: Record<AppointmentStatus, StatusMeta> = {
  SCHEDULED: {
    label: 'Agendada',
    badgeClass: 'bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-300',
    accentClass: 'bg-blue-500',
  },
  CONFIRMED: {
    label: 'Confirmada',
    badgeClass: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-300',
    accentClass: 'bg-emerald-500',
  },
  COMPLETED: {
    label: 'Atendida',
    badgeClass: 'bg-violet-100 text-violet-700 dark:bg-violet-900/30 dark:text-violet-300',
    accentClass: 'bg-violet-500',
  },
  CANCELLED: {
    label: 'Cancelada',
    badgeClass: 'bg-red-100 text-red-600 dark:bg-red-900/30 dark:text-red-400',
    accentClass: 'bg-red-400',
  },
  NO_SHOW: {
    label: 'No asistió',
    badgeClass: 'bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-300',
    accentClass: 'bg-amber-500',
  },
};

/** Qué permite cada estado (COMPLETED, CANCELLED y NO_SHOW son finales). */
export const STATUS_ACTIONS: Record<AppointmentStatus, readonly AppointmentAction[]> = {
  SCHEDULED: ['confirm', 'complete', 'no_show', 'edit', 'cancel'],
  CONFIRMED: ['complete', 'no_show', 'edit', 'cancel'],
  COMPLETED: [],
  CANCELLED: [],
  NO_SHOW: [],
};

export const ACTION_LABELS: Record<AppointmentAction, string> = {
  confirm: 'Confirmar',
  complete: 'Atendida',
  no_show: 'No asistió',
  edit: 'Editar',
  cancel: 'Cancelar',
};

/** Comando de estado del backend para cada acción de transición. */
export const ACTION_COMMAND: Partial<Record<AppointmentAction, AppointmentStatusCommand>> = {
  confirm: 'CONFIRM',
  complete: 'COMPLETE',
  no_show: 'NO_SHOW',
};

export interface ActionAvailability {
  action: AppointmentAction;
  enabled: boolean;
  /** Explica por qué aún no se puede (para title/aria-describedby). */
  reason?: string;
}

/**
 * Acciones disponibles para una cita combinando su estado con las ventanas de
 * tiempo del backend: "Atendida" desde 1 h antes del inicio y "No asistió" solo
 * después de la hora de inicio.
 */
export function getActionAvailability(appointment: Appointment, now: Date): ActionAvailability[] {
  const start = new Date(appointment.startsAt).getTime();
  const nowMs = now.getTime();
  return STATUS_ACTIONS[appointment.status].map(action => {
    if (action === 'complete' && nowMs < start - EARLY_COMPLETION_MINUTES * 60_000) {
      return { action, enabled: false, reason: 'Disponible desde 1 h antes de la cita' };
    }
    if (action === 'no_show' && nowMs < start) {
      return { action, enabled: false, reason: 'Disponible a partir de la hora de la cita' };
    }
    return { action, enabled: true };
  });
}

/** Opciones del filtro de estado de la agenda. `ACTIVE` agrupa los estados vivos. */
export const STATUS_FILTERS: { value: string; label: string; statuses: readonly AppointmentStatus[] }[] = [
  { value: '', label: 'Todos los estados', statuses: [] },
  { value: 'ACTIVE', label: 'Pendientes', statuses: ['SCHEDULED', 'CONFIRMED'] },
  { value: 'SCHEDULED', label: STATUS_META.SCHEDULED.label, statuses: ['SCHEDULED'] },
  { value: 'CONFIRMED', label: STATUS_META.CONFIRMED.label, statuses: ['CONFIRMED'] },
  { value: 'COMPLETED', label: STATUS_META.COMPLETED.label, statuses: ['COMPLETED'] },
  { value: 'NO_SHOW', label: STATUS_META.NO_SHOW.label, statuses: ['NO_SHOW'] },
  { value: 'CANCELLED', label: STATUS_META.CANCELLED.label, statuses: ['CANCELLED'] },
];

export const statusesForFilter = (value: string): readonly AppointmentStatus[] =>
  STATUS_FILTERS.find(f => f.value === value)?.statuses ?? [];

const PRACTITIONER_ROLE_LABELS: Record<string, string> = {
  admin: 'Administrador',
  optometrist: 'Optometrista',
};

export const practitionerRoleLabel = (role: string | null | undefined): string | null =>
  role ? PRACTITIONER_ROLE_LABELS[role.toLowerCase()] ?? null : null;
