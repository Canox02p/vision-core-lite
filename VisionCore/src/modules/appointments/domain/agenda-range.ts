import { addDays, addWeeks, format, isSameDay, startOfDay, startOfWeek } from 'date-fns';
import { es } from 'date-fns/locale';
import type { Appointment } from './appointment';
import { sortByStart } from './appointment';

/** day/week = listas; calendar = cuadrícula semanal por horas. */
export type AgendaViewMode = 'day' | 'week' | 'calendar';

/** Rango [from, to) en hora LOCAL del navegador. */
export interface DateRange {
  from: Date;
  to: Date;
}

/** La semana de la agenda empieza en lunes (convención es-MX de date-fns). */
const WEEK_OPTIONS = { weekStartsOn: 1 as const };

export function rangeFor(mode: AgendaViewMode, anchor: Date): DateRange {
  if (mode === 'day') {
    const from = startOfDay(anchor);
    return { from, to: addDays(from, 1) };
  }
  const from = startOfWeek(anchor, WEEK_OPTIONS);
  return { from, to: addDays(from, 7) };
}

export function shiftAnchor(mode: AgendaViewMode, anchor: Date, direction: -1 | 1): Date {
  return mode === 'day' ? addDays(anchor, direction) : addWeeks(anchor, direction);
}

/** Días calendario dentro del rango (el fin es exclusivo). */
export function daysInRange(range: DateRange): Date[] {
  const days: Date[] = [];
  for (let d = range.from; d < range.to; d = addDays(d, 1)) days.push(d);
  return days;
}

export const dayKey = (date: Date): string => format(date, 'yyyy-MM-dd');

export interface AgendaDay {
  key: string;
  date: Date;
  appointments: Appointment[];
}

/** Agrupa las citas por día local y las ordena por hora de inicio. */
export function groupByDay(appointments: readonly Appointment[], days: readonly Date[]): AgendaDay[] {
  const buckets = new Map<string, Appointment[]>();
  for (const appt of sortByStart(appointments)) {
    const key = dayKey(new Date(appt.startsAt));
    const list = buckets.get(key);
    if (list) list.push(appt);
    else buckets.set(key, [appt]);
  }
  return days.map(date => {
    const key = dayKey(date);
    return { key, date, appointments: buckets.get(key) ?? [] };
  });
}

const capitalize = (s: string) => (s ? s.charAt(0).toUpperCase() + s.slice(1) : s);

/** "Martes 1 de diciembre de 2026" / "30 nov – 6 dic 2026". */
export function formatRangeLabel(mode: AgendaViewMode, range: DateRange): string {
  if (mode === 'day') {
    return capitalize(format(range.from, "EEEE d 'de' MMMM 'de' yyyy", { locale: es }));
  }
  const last = addDays(range.to, -1);
  const sameMonth = range.from.getMonth() === last.getMonth();
  const sameYear = range.from.getFullYear() === last.getFullYear();
  const start = format(range.from, sameMonth ? 'd' : sameYear ? 'd MMM' : 'd MMM yyyy', { locale: es });
  const end = format(last, 'd MMM yyyy', { locale: es });
  return `${start} – ${end}`;
}

/** "Lunes 30 de noviembre". */
export const formatDayHeading = (date: Date): string =>
  capitalize(format(date, "EEEE d 'de' MMMM", { locale: es }));

/** "lun 30 nov · 10:30" para listados compactos (perfil del paciente). */
export const formatShortDateTime = (iso: string): string =>
  format(new Date(iso), "EEE d MMM · HH:mm", { locale: es });

export const formatTime = (iso: string): string => format(new Date(iso), 'HH:mm');

export const isToday = (date: Date, now: Date = new Date()): boolean => isSameDay(date, now);

export const formatDuration = (minutes: number): string => {
  if (minutes < 60) return `${minutes} min`;
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return m ? `${h} h ${m} min` : `${h} h`;
};
