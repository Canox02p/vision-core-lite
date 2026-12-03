import { format } from 'date-fns';
import { es } from 'date-fns/locale';

/** Horario de un día ("HH:MM"); null = cerrado. Índice 0 = domingo … 6 = sábado. */
export interface DayHours {
  open: string;
  close: string;
}
export type WeeklyHours = ReadonlyArray<DayHours | null>;

export const hhmmToMinutes = (hhmm: string): number => Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3, 5));

export const hoursFor = (date: Date, hours: WeeklyHours | null): DayHours | null | undefined =>
  hours ? hours[date.getDay()] ?? null : undefined;

/**
 * Pre-validación en la UI (hora local del navegador = hora de la clínica). El
 * backend es la autoridad: esto solo avisa antes de enviar.
 */
export function hoursViolation(start: Date, end: Date, hours: WeeklyHours | null): string | null {
  const day = hoursFor(start, hours);
  if (day === undefined) return null; // sin configuración: no se valida aquí
  const weekday = format(start, 'EEEE', { locale: es });
  if (day === null) return `La clínica no abre los ${weekday.endsWith('s') ? weekday : `${weekday}s`}`;
  const startMin = start.getHours() * 60 + start.getMinutes();
  const endMin = startMin + Math.round((end.getTime() - start.getTime()) / 60_000);
  if (startMin < hhmmToMinutes(day.open) || endMin > hhmmToMinutes(day.close)) {
    return `Fuera del horario de atención (${weekday} de ${day.open} a ${day.close})`;
  }
  return null;
}

export function describeHours(date: Date, hours: WeeklyHours | null): string | null {
  const day = hoursFor(date, hours);
  if (day === undefined) return null;
  const weekday = format(date, 'EEEE', { locale: es });
  return day ? `Horario del ${weekday}: ${day.open} a ${day.close}` : `La clínica cierra los ${weekday.endsWith('s') ? weekday : `${weekday}s`}`;
}
