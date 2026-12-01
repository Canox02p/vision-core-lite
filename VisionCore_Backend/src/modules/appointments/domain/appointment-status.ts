export const AppointmentStatus = {
    SCHEDULED: 'SCHEDULED',
    CONFIRMED: 'CONFIRMED',
    COMPLETED: 'COMPLETED',
    CANCELLED: 'CANCELLED',
    NO_SHOW: 'NO_SHOW',
} as const;

export type AppointmentStatus = typeof AppointmentStatus[keyof typeof AppointmentStatus];

export const APPOINTMENT_STATUSES: readonly AppointmentStatus[] = Object.values(AppointmentStatus);

/** Estados "vivos": ocupan agenda y todavía se pueden modificar. */
export const ACTIVE_STATUSES: readonly AppointmentStatus[] = [AppointmentStatus.SCHEDULED, AppointmentStatus.CONFIRMED];

export const isActiveStatus = (s: AppointmentStatus): boolean => ACTIVE_STATUSES.includes(s);

export const isAppointmentStatus = (v: unknown): v is AppointmentStatus =>
    typeof v === 'string' && (APPOINTMENT_STATUSES as readonly string[]).includes(v);
