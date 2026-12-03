import { useMemo } from 'react';
import { format, isSameDay } from 'date-fns';
import { es } from 'date-fns/locale';
import { cn } from '@/lib/utils';
import type { Appointment } from '../domain/appointment';
import { STATUS_META } from '../domain/appointment-status';
import { hhmmToMinutes, hoursFor, type WeeklyHours } from '../domain/business-hours';

const SLOT_MINUTES = 30;
const PX_PER_MINUTE = 1.1;
const MIN_BLOCK_PX = 24;
const FALLBACK_RANGE = { start: 8 * 60, end: 20 * 60 };

interface Props {
  /** Los 7 días (hora local) que muestra la cuadrícula. */
  days: Date[];
  appointments: readonly Appointment[];
  businessHours: WeeklyHours | null;
  now: Date;
  selectedId: string | null;
  onSelect: (appointment: Appointment) => void;
  onCreateAt: (start: Date) => void;
}

interface Placed {
  appointment: Appointment;
  top: number;
  height: number;
  lane: number;
  lanes: number;
}

const minutesOf = (d: Date) => d.getHours() * 60 + d.getMinutes();

/** Rango visible: del primer horario de apertura al último cierre (y lo que se salga). */
function visibleRange(days: Date[], hours: WeeklyHours | null, appointments: readonly Appointment[]) {
  let start = Infinity;
  let end = -Infinity;
  for (const d of days) {
    const h = hoursFor(d, hours);
    if (h) {
      start = Math.min(start, hhmmToMinutes(h.open));
      end = Math.max(end, hhmmToMinutes(h.close));
    }
  }
  for (const a of appointments) {
    start = Math.min(start, minutesOf(new Date(a.startsAt)));
    end = Math.max(end, minutesOf(new Date(a.startsAt)) + a.durationMinutes);
  }
  if (!Number.isFinite(start) || !Number.isFinite(end)) return FALLBACK_RANGE;
  return { start: Math.floor(start / 60) * 60, end: Math.min(24 * 60, Math.ceil(end / 60) * 60) };
}

/**
 * Reparte las citas que se traslapan en carriles (p. ej. dos profesionales a la
 * misma hora): cada grupo conectado usa tantas columnas como su máximo traslape.
 */
function placeDay(appointments: Appointment[], rangeStart: number): Placed[] {
  const sorted = [...appointments].sort((a, b) => new Date(a.startsAt).getTime() - new Date(b.startsAt).getTime());
  const placed: Placed[] = [];
  let cluster: Placed[] = [];
  let clusterEnd = -Infinity;
  let laneEnds: number[] = [];

  const flush = () => {
    const lanes = Math.max(1, laneEnds.length);
    for (const p of cluster) p.lanes = lanes;
    placed.push(...cluster);
    cluster = [];
    laneEnds = [];
  };

  for (const a of sorted) {
    const start = minutesOf(new Date(a.startsAt));
    const end = start + a.durationMinutes;
    if (start >= clusterEnd && cluster.length) flush();
    let lane = laneEnds.findIndex(e => e <= start);
    if (lane === -1) {
      lane = laneEnds.length;
      laneEnds.push(end);
    } else {
      laneEnds[lane] = end;
    }
    clusterEnd = Math.max(clusterEnd, end);
    cluster.push({
      appointment: a,
      top: (start - rangeStart) * PX_PER_MINUTE,
      height: Math.max(MIN_BLOCK_PX, a.durationMinutes * PX_PER_MINUTE - 2),
      lane,
      lanes: 1,
    });
  }
  if (cluster.length) flush();
  return placed;
}

const hourLabel = (minutes: number) => `${String(Math.floor(minutes / 60)).padStart(2, '0')}:00`;

export function WeekCalendar({ days, appointments, businessHours, now, selectedId, onSelect, onCreateAt }: Props) {
  const range = useMemo(() => visibleRange(days, businessHours, appointments), [days, businessHours, appointments]);
  const height = (range.end - range.start) * PX_PER_MINUTE;
  const slots = useMemo(() => {
    const list: number[] = [];
    for (let m = range.start; m < range.end; m += SLOT_MINUTES) list.push(m);
    return list;
  }, [range]);

  const byDay = useMemo(
    () => days.map(d => placeDay(appointments.filter(a => isSameDay(new Date(a.startsAt), d)), range.start)),
    [days, appointments, range.start],
  );

  const nowTop = (minutesOf(now) - range.start) * PX_PER_MINUTE;
  const nowVisible = nowTop >= 0 && nowTop <= height;

  return (
    <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-100 dark:border-slate-800 shadow-sm overflow-hidden">
      <div className="overflow-x-auto">
        <div className="min-w-[760px]">
          {/* Encabezado de días */}
          <div className="grid grid-cols-[3.5rem_repeat(7,minmax(0,1fr))] border-b border-slate-100 dark:border-slate-800 sticky top-0 bg-white dark:bg-slate-900 z-20">
            <div />
            {days.map(d => {
              const today = isSameDay(d, now);
              const closed = hoursFor(d, businessHours) === null;
              return (
                <div key={d.toISOString()} className="px-2 py-3 text-center border-l border-slate-100 dark:border-slate-800">
                  <p className={cn('text-[11px] font-bold uppercase tracking-wider', today ? 'text-primary' : 'text-slate-400')}>
                    {format(d, 'EEE', { locale: es })}
                  </p>
                  <p className={cn('text-lg font-black leading-tight', today ? 'text-primary' : 'text-slate-800 dark:text-white')}>
                    {format(d, 'd')}
                  </p>
                  {closed && <p className="text-[10px] text-slate-400">Cerrado</p>}
                </div>
              );
            })}
          </div>

          {/* Cuerpo */}
          <div className="grid grid-cols-[3.5rem_repeat(7,minmax(0,1fr))]">
            <div className="relative" style={{ height }} aria-hidden="true">
              {slots.filter(m => m % 60 === 0).map(m => (
                <span key={m} className={cn('absolute right-2 text-[10px] font-semibold text-slate-400', m === range.start ? 'translate-y-0.5' : '-translate-y-1/2')}
                  style={{ top: (m - range.start) * PX_PER_MINUTE }}>
                  {hourLabel(m)}
                </span>
              ))}
            </div>

            {days.map((d, dayIndex) => {
              const dayHours = hoursFor(d, businessHours);
              const today = isSameDay(d, now);
              return (
                <div key={d.toISOString()} className="relative border-l border-slate-100 dark:border-slate-800" style={{ height }}>
                  {/* Franjas de 30 min: clic para agendar */}
                  {slots.map(m => {
                    const slotStart = new Date(d.getFullYear(), d.getMonth(), d.getDate(), Math.floor(m / 60), m % 60);
                    const open = dayHours === undefined
                      || (dayHours !== null && m >= hhmmToMinutes(dayHours.open) && m + SLOT_MINUTES <= hhmmToMinutes(dayHours.close));
                    const past = slotStart.getTime() < now.getTime() - 15 * 60_000;
                    const canCreate = open && !past;
                    return (
                      <button
                        key={m}
                        type="button"
                        disabled={!canCreate}
                        tabIndex={canCreate ? 0 : -1}
                        onClick={() => onCreateAt(slotStart)}
                        aria-label={canCreate ? `Agendar el ${format(slotStart, "EEEE d 'a las' HH:mm", { locale: es })}` : undefined}
                        className={cn(
                          'absolute inset-x-0 block w-full border-t focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary/40',
                          m % 60 === 0 ? 'border-slate-100 dark:border-slate-800' : 'border-slate-50 dark:border-slate-800/40',
                          !open && 'bg-[repeating-linear-gradient(135deg,transparent,transparent_6px,rgb(148_163_184/0.12)_6px,rgb(148_163_184/0.12)_8px)] cursor-not-allowed',
                          canCreate && 'hover:bg-primary/5 cursor-pointer',
                        )}
                        style={{ top: (m - range.start) * PX_PER_MINUTE, height: SLOT_MINUTES * PX_PER_MINUTE }}
                      />
                    );
                  })}

                  {/* Citas */}
                  {byDay[dayIndex]!.map(({ appointment: a, top, height: h, lane, lanes }) => {
                    const meta = STATUS_META[a.status];
                    const inactive = a.status === 'CANCELLED' || a.status === 'NO_SHOW';
                    const start = new Date(a.startsAt);
                    return (
                      <button
                        key={a.id}
                        type="button"
                        onClick={() => onSelect(a)}
                        aria-pressed={selectedId === a.id}
                        aria-label={`${format(start, 'HH:mm')} ${a.patient.name}, ${meta.label}`}
                        title={`${format(start, 'HH:mm')}–${format(new Date(a.endsAt), 'HH:mm')} · ${a.patient.name} · ${meta.label}${a.practitioner ? ` · ${a.practitioner.name}` : ''}`}
                        className={cn(
                          'absolute z-10 rounded-lg text-left overflow-hidden flex shadow-sm transition-shadow focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary',
                          meta.badgeClass,
                          inactive && 'opacity-60',
                          selectedId === a.id ? 'ring-2 ring-primary shadow-md' : 'hover:shadow-md',
                        )}
                        style={{
                          top: top + 1,
                          height: h,
                          left: `calc(${(lane / lanes) * 100}% + 2px)`,
                          width: `calc(${100 / lanes}% - 4px)`,
                        }}
                      >
                        <span className={cn('w-1 shrink-0', meta.accentClass)} aria-hidden="true" />
                        <span className="px-1.5 py-0.5 min-w-0 text-[11px] leading-tight">
                          <span className={cn('block font-bold truncate', a.status === 'CANCELLED' && 'line-through')}>{a.patient.name}</span>
                          {h >= 36 && <span className="block truncate opacity-80">{format(start, 'HH:mm')} · {meta.label}</span>}
                        </span>
                      </button>
                    );
                  })}

                  {today && nowVisible && (
                    <div className="absolute inset-x-0 z-20 pointer-events-none" style={{ top: nowTop }} aria-hidden="true">
                      <div className="h-px bg-red-500" />
                      <div className="absolute -left-1 -top-1 w-2 h-2 rounded-full bg-red-500" />
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </div>
      <p className="px-4 py-2 text-[11px] text-slate-400 border-t border-slate-100 dark:border-slate-800">
        Haz clic en un espacio libre para agendar. Las franjas rayadas están fuera del horario de atención.
      </p>
    </div>
  );
}
