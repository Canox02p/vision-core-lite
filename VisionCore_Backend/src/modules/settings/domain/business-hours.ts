import { ValidationError } from '../../../shared/domain/errors';
import { zonedDateKey, zonedMinutesOfDay, zonedParts } from '../../../shared/domain/zoned-time';

export interface DayHours {
    /** "HH:MM" (24 h) */
    open: string;
    close: string;
}

/** Siete posiciones: 0 = domingo … 6 = sábado; null = cerrado ese día. */
export type WeeklyHours = ReadonlyArray<DayHours | null>;

export const WEEKDAY_NAMES = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'] as const;

const HHMM = /^([01]\d|2[0-3]):[0-5]\d$/;
const toMinutes = (hhmm: string): number => Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3, 5));

/**
 * Horario de atención semanal (value object). Una cita debe empezar y terminar
 * dentro del horario del MISMO día, en la hora local de la clínica.
 */
export class BusinessHours {
    private constructor(private readonly days: WeeklyHours) {}

    static create(days: WeeklyHours): BusinessHours {
        if (!Array.isArray(days) || days.length !== 7) {
            throw new ValidationError('El horario debe tener los 7 días de la semana', 'BUSINESS_HOURS_INVALID');
        }
        const normalized = days.map((d, i) => {
            if (d === null) return null;
            const label = WEEKDAY_NAMES[i];
            if (!HHMM.test(d.open) || !HHMM.test(d.close)) {
                throw new ValidationError(`Horario del ${label}: usa el formato HH:MM`, 'BUSINESS_HOURS_INVALID');
            }
            if (toMinutes(d.close) <= toMinutes(d.open)) {
                throw new ValidationError(`Horario del ${label}: el cierre debe ser después de la apertura`, 'BUSINESS_HOURS_INVALID');
            }
            return { open: d.open, close: d.close };
        });
        if (normalized.every(d => d === null)) {
            throw new ValidationError('La clínica debe abrir al menos un día', 'BUSINESS_HOURS_INVALID');
        }
        return new BusinessHours(normalized);
    }

    /** Lunes a viernes 9-19 h, sábado 9-14 h, domingo cerrado. */
    static standard(): BusinessHours {
        const weekday = { open: '09:00', close: '19:00' };
        return BusinessHours.create([null, weekday, weekday, weekday, weekday, weekday, { open: '09:00', close: '14:00' }]);
    }

    forWeekday(weekday: number): DayHours | null {
        return this.days[weekday] ?? null;
    }

    /** null si [start, end) cabe en el horario; si no, el motivo para el usuario. */
    violation(start: Date, end: Date, timeZone: string): string | null {
        const { weekday } = zonedParts(start, timeZone);
        const label = WEEKDAY_NAMES[weekday] ?? '';
        const hours = this.forWeekday(weekday);
        // "lunes" ya es plural; "domingo" → "domingos".
        if (!hours) return `La clínica no abre los ${label.endsWith('s') ? label : `${label}s`}`;
        const range = `${label} de ${hours.open} a ${hours.close}`;
        if (zonedDateKey(start, timeZone) !== zonedDateKey(new Date(end.getTime() - 1), timeZone)) {
            return `La cita debe terminar el mismo día (horario: ${range})`;
        }
        const startMin = zonedMinutesOfDay(start, timeZone);
        const endMin = startMin + Math.round((end.getTime() - start.getTime()) / 60_000);
        if (startMin < toMinutes(hours.open) || endMin > toMinutes(hours.close)) {
            return `Fuera del horario de atención (${range})`;
        }
        return null;
    }

    toPrimitives(): Array<DayHours | null> {
        return this.days.map(d => (d ? { ...d } : null));
    }
}
