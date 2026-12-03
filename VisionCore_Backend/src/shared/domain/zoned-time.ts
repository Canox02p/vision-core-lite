/**
 * Utilidades de fecha en la zona horaria de la clínica, sin dependencias
 * (usa Intl). Toda regla de "qué día es" u "horario de atención" debe pasar por
 * aquí: el servidor corre en UTC, pero la clínica vive en su hora local.
 */

export interface ZonedParts {
    year: number;
    /** 1-12 */
    month: number;
    day: number;
    hour: number;
    minute: number;
    second: number;
    /** 0 = domingo … 6 = sábado */
    weekday: number;
}

const WEEKDAY_INDEX: Record<string, number> = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };
const formatters = new Map<string, Intl.DateTimeFormat>();

const formatterFor = (timeZone: string): Intl.DateTimeFormat => {
    let f = formatters.get(timeZone);
    if (!f) {
        f = new Intl.DateTimeFormat('en-US', {
            timeZone, hourCycle: 'h23', weekday: 'short',
            year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit',
        });
        formatters.set(timeZone, f);
    }
    return f;
};

export const isValidTimeZone = (timeZone: string): boolean => {
    try {
        new Intl.DateTimeFormat('en-US', { timeZone });
        return true;
    } catch {
        return false;
    }
};

export const zonedParts = (date: Date, timeZone: string): ZonedParts => {
    const parts: Record<string, string> = {};
    for (const p of formatterFor(timeZone).formatToParts(date)) parts[p.type] = p.value;
    return {
        year: Number(parts.year),
        month: Number(parts.month),
        day: Number(parts.day),
        hour: Number(parts.hour),
        minute: Number(parts.minute),
        second: Number(parts.second),
        weekday: WEEKDAY_INDEX[parts.weekday ?? ''] ?? 0,
    };
};

/** Diferencia (ms) entre la hora local de la zona y UTC en ese instante. */
const offsetMs = (date: Date, timeZone: string): number => {
    const p = zonedParts(date, timeZone);
    const asUtc = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second);
    return asUtc - (date.getTime() - date.getUTCMilliseconds());
};

/** Instante UTC que corresponde a una fecha/hora local de la zona. */
export const zonedTimeToUtc = (year: number, month: number, day: number, hour: number, minute: number, timeZone: string): Date => {
    const guess = Date.UTC(year, month - 1, day, hour, minute);
    const first = offsetMs(new Date(guess), timeZone);
    let utc = guess - first;
    // Segunda pasada por si el desfase cambia justo en ese día (horario de verano).
    const second = offsetMs(new Date(utc), timeZone);
    if (second !== first) utc = guess - second;
    return new Date(utc);
};

const pad = (n: number) => String(n).padStart(2, '0');

/** "YYYY-MM-DD" del día local en la zona. */
export const zonedDateKey = (date: Date, timeZone: string): string => {
    const p = zonedParts(date, timeZone);
    return `${p.year}-${pad(p.month)}-${pad(p.day)}`;
};

export const startOfZonedDay = (date: Date, timeZone: string): Date => {
    const p = zonedParts(date, timeZone);
    return zonedTimeToUtc(p.year, p.month, p.day, 0, 0, timeZone);
};

/** Inicio del día local que está `days` días después (o antes) de `date`. */
export const addZonedDays = (date: Date, days: number, timeZone: string): Date => {
    const p = zonedParts(date, timeZone);
    const target = new Date(Date.UTC(p.year, p.month - 1, p.day + days));
    return zonedTimeToUtc(target.getUTCFullYear(), target.getUTCMonth() + 1, target.getUTCDate(), 0, 0, timeZone);
};

/** Lunes 00:00 local de la semana de `date`. */
export const startOfZonedWeek = (date: Date, timeZone: string): Date => {
    const { weekday } = zonedParts(date, timeZone);
    return addZonedDays(date, -((weekday + 6) % 7), timeZone);
};

export const startOfZonedMonth = (date: Date, timeZone: string): Date => {
    const p = zonedParts(date, timeZone);
    return zonedTimeToUtc(p.year, p.month, 1, 0, 0, timeZone);
};

/** Minutos desde la medianoche local (0-1439). */
export const zonedMinutesOfDay = (date: Date, timeZone: string): number => {
    const p = zonedParts(date, timeZone);
    return p.hour * 60 + p.minute;
};

/** Días calendario entre dos claves "YYYY-MM-DD" (b - a). */
export const daysBetweenKeys = (a: string, b: string): number => {
    const toUtc = (k: string) => {
        const [y, m, d] = k.split('-').map(Number);
        return Date.UTC(y!, m! - 1, d!);
    };
    return Math.round((toUtc(b) - toUtc(a)) / 86_400_000);
};
