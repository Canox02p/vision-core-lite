import { ValidationError } from '../../../shared/domain/errors';
import { daysBetweenKeys, zonedDateKey, zonedTimeToUtc } from '../../../shared/domain/zoned-time';
import type { BookingRules } from './ports/booking-calendar';

/** Una solicitud pública debe llegar con al menos esta anticipación. */
export const MIN_LEAD_MINUTES = 60;
/** Hasta cuántos días adelante se puede pedir cita desde la página pública. */
export const MAX_DAYS_AHEAD = 60;
/** Los horarios se ofrecen cada 30 minutos (o cada duración, si es menor). */
const MAX_STEP_MINUTES = 30;

const MINUTE_MS = 60_000;
const toMinutes = (hhmm: string) => Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3, 5));
const pad = (n: number) => String(n).padStart(2, '0');

export interface CalendarDate { year: number; month: number; day: number; key: string }

/** "2026-12-08" → fecha de calendario válida (rechaza 2026-02-30). */
export const parseDateKey = (key: string): CalendarDate => {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(key);
    const [year, month, day] = m ? [Number(m[1]), Number(m[2]), Number(m[3])] : [NaN, NaN, NaN];
    const probe = new Date(Date.UTC(year, month - 1, day));
    if (!m || probe.getUTCFullYear() !== year || probe.getUTCMonth() !== month - 1 || probe.getUTCDate() !== day) {
        throw new ValidationError('La fecha debe tener el formato AAAA-MM-DD', 'BOOKING_DATE_INVALID');
    }
    return { year, month, day, key };
};

/** Cita ya existente que ocupa agenda (activa). */
export interface BusyAppointment {
    start: Date;
    end: Date;
    practitionerId: string | null;
}

export interface FreeSlot {
    /** "HH:MM" en la hora local de la clínica. */
    time: string;
    startsAt: Date;
    endsAt: Date;
    /** A quién se asignaría (null si la clínica no tiene profesionales registrados). */
    practitionerId: string | null;
}

export interface DayAvailability {
    date: string;
    timezone: string;
    open: boolean;
    hours: { open: string; close: string } | null;
    durationMinutes: number;
    slots: FreeSlot[];
}

/** La fecha pedida debe estar entre hoy y MAX_DAYS_AHEAD días (en la hora de la clínica). */
export const assertBookableDate = (date: CalendarDate, now: Date, timezone: string): void => {
    const ahead = daysBetweenKeys(zonedDateKey(now, timezone), date.key);
    if (ahead < 0) throw new ValidationError('Esa fecha ya pasó. Elige hoy o un día posterior.', 'BOOKING_DATE_IN_PAST');
    if (ahead > MAX_DAYS_AHEAD) {
        throw new ValidationError(`Solo se pueden pedir citas con hasta ${MAX_DAYS_AHEAD} días de anticipación`, 'BOOKING_DATE_TOO_FAR');
    }
};

/**
 * Horarios libres de un día. Reglas:
 *  - dentro del horario de atención de ese día (la cita completa cabe antes del cierre);
 *  - con la duración por defecto de la configuración;
 *  - con al menos MIN_LEAD_MINUTES de anticipación;
 *  - sin traslapes: cada profesional atiende una cita a la vez. Una cita sin
 *    profesional asignado también ocupa a alguien, así que resta capacidad.
 */
export const computeAvailability = (input: {
    date: CalendarDate;
    rules: BookingRules;
    now: Date;
    busy: readonly BusyAppointment[];
    /** Profesionales activos que pueden atender citas. */
    practitionerIds: readonly string[];
}): DayAvailability => {
    const { date, rules, now, busy, practitionerIds } = input;
    const duration = rules.defaultAppointmentMinutes;
    const weekday = new Date(Date.UTC(date.year, date.month - 1, date.day)).getUTCDay();
    const hours = rules.weeklyHours[weekday] ?? null;
    const base = { date: date.key, timezone: rules.timezone, hours, durationMinutes: duration };
    if (!hours) return { ...base, open: false, slots: [] };

    const step = Math.min(duration, MAX_STEP_MINUTES);
    const earliest = now.getTime() + MIN_LEAD_MINUTES * MINUTE_MS;
    const close = toMinutes(hours.close);
    const slots: FreeSlot[] = [];

    for (let t = toMinutes(hours.open); t + duration <= close; t += step) {
        const startsAt = zonedTimeToUtc(date.year, date.month, date.day, Math.floor(t / 60), t % 60, rules.timezone);
        if (startsAt.getTime() < earliest) continue;
        const endsAt = new Date(startsAt.getTime() + duration * MINUTE_MS);
        const overlapping = busy.filter(a => a.start.getTime() < endsAt.getTime() && startsAt.getTime() < a.end.getTime());

        let practitionerId: string | null;
        if (practitionerIds.length === 0) {
            // Sin profesionales registrados: la clínica atiende una cita a la vez.
            if (overlapping.length > 0) continue;
            practitionerId = null;
        } else {
            const busyIds = new Set(overlapping.map(a => a.practitionerId).filter((id): id is string => !!id));
            const free = practitionerIds.filter(id => !busyIds.has(id));
            const unassigned = overlapping.filter(a => !a.practitionerId || !practitionerIds.includes(a.practitionerId)).length;
            if (free.length - unassigned <= 0) continue;
            practitionerId = free[0]!;
        }
        slots.push({ time: `${pad(Math.floor(t / 60))}:${pad(t % 60)}`, startsAt, endsAt, practitionerId });
    }
    return { ...base, open: true, slots };
};
