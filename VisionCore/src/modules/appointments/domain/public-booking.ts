import type { DayHours } from './business-hours';

/** Horarios libres de un día (GET /public/availability). */
export interface PublicAvailability {
  date: string;
  timezone: string;
  open: boolean;
  hours: { open: string; close: string } | null;
  durationMinutes: number;
  slots: Array<{ time: string; startsAt: string }>;
}

export interface PublicAppointmentRequest {
  name: string;
  phone: string;
  email?: string;
  /** AAAA-MM-DD y HH:MM en la hora de la clínica. */
  date: string;
  time: string;
  reason?: string;
  /** Campo trampa para bots: siempre vacío. */
  website?: string;
}

export interface PublicAppointmentConfirmation {
  reference: string;
  date: string;
  time: string;
  startsAt: string;
  endsAt: string;
  durationMinutes: number;
  status: string;
}

export interface PublicBookingRepository {
  availability(date: string, signal?: AbortSignal): Promise<PublicAvailability>;
  request(input: PublicAppointmentRequest): Promise<PublicAppointmentConfirmation>;
}

export interface BookingDay {
  key: string;
  weekday: string;
  day: number;
  month: string;
  /** Según el horario semanal (si se conoce); el servidor tiene la última palabra. */
  open: boolean;
}

/** "AAAA-MM-DD" de hoy en la zona horaria de la clínica. */
export const todayKey = (timeZone: string, now = new Date()): string =>
  new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(now);

const fromKey = (key: string) => {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(Date.UTC(y!, m! - 1, d!, 12));
};

/** Los próximos `count` días (desde hoy en la clínica), marcando los que cierra. */
export function upcomingDays(count: number, timeZone: string, weeklyHours?: ReadonlyArray<DayHours | null>): BookingDay[] {
  const start = fromKey(todayKey(timeZone));
  return Array.from({ length: count }, (_, i) => {
    const d = new Date(start.getTime() + i * 86_400_000);
    const key = d.toISOString().slice(0, 10);
    return {
      key,
      weekday: i === 0 ? 'Hoy' : i === 1 ? 'Mañana' : d.toLocaleDateString('es-MX', { weekday: 'short', timeZone: 'UTC' }).replace('.', ''),
      day: d.getUTCDate(),
      month: d.toLocaleDateString('es-MX', { month: 'short', timeZone: 'UTC' }).replace('.', ''),
      open: weeklyHours ? weeklyHours[d.getUTCDay()] != null : true,
    };
  });
}

/** "miércoles 2 de diciembre" a partir de "2026-12-02". */
export const longDateLabel = (key: string): string =>
  fromKey(key).toLocaleDateString('es-MX', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' });
