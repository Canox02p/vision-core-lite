import { useState } from 'react';
import { cn } from '@/lib/utils';
import { activeCount, type DashboardSummary } from '../domain/dashboard';

const DAY_LABELS = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'];
const PLOT_HEIGHT = 200;

/** Marcas de eje "redondas": 0, la mitad y el máximo (enteros). */
const ticksFor = (max: number): number[] => {
  const top = Math.max(2, Math.ceil(max / 2) * 2);
  return [0, top / 2, top];
};

const capitalize = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

const parseKey = (key: string) => {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y!, m! - 1, d!);
};

/**
 * Citas por día de la semana actual: una sola serie (barras de un color), sin
 * leyenda; el detalle por estado vive en el tooltip y en la tabla accesible.
 */
export function WeekBarChart({ week, todayKey }: { week: DashboardSummary['week']; todayKey: string }) {
  const [hovered, setHovered] = useState<number | null>(null);
  const values = week.days.map(activeCount);
  const ticks = ticksFor(Math.max(...values, 0));
  const top = ticks[ticks.length - 1]!;

  return (
    <figure className="self-start bg-white dark:bg-slate-900 rounded-3xl border border-slate-100 dark:border-slate-800 shadow-sm p-5">
      <figcaption className="mb-4">
        <p className="font-bold text-slate-800 dark:text-white">Citas de esta semana</p>
        <p className="text-xs text-slate-400">Por día, sin contar las canceladas</p>
      </figcaption>

      <div className="flex gap-3" aria-hidden="true">
        {/* Eje Y */}
        <div className="relative w-6 shrink-0 text-[10px] text-slate-400 tabular-nums" style={{ height: PLOT_HEIGHT }}>
          {ticks.map(t => (
            <span key={t} className="absolute right-0 -translate-y-1/2" style={{ top: PLOT_HEIGHT - (t / top) * PLOT_HEIGHT }}>{t}</span>
          ))}
        </div>

        <div className="relative flex-1">
          {/* Líneas guía: finas, sólidas y discretas */}
          {ticks.map(t => (
            <div key={t} className={cn('absolute inset-x-0 h-px', t === 0 ? 'bg-slate-200 dark:bg-slate-700' : 'bg-slate-100 dark:bg-slate-800')}
              style={{ top: PLOT_HEIGHT - (t / top) * PLOT_HEIGHT }} />
          ))}

          <div className="relative grid grid-cols-7" style={{ height: PLOT_HEIGHT }}>
            {week.days.map((d, i) => {
              const value = values[i]!;
              const isToday = d.date === todayKey;
              const barHeight = (value / top) * PLOT_HEIGHT;
              return (
                <div key={d.date} className="relative flex items-end justify-center"
                  onMouseEnter={() => setHovered(i)} onMouseLeave={() => setHovered(h => (h === i ? null : h))}>
                  {isToday && value > 0 && (
                    <span className="absolute text-[11px] font-bold text-slate-700 dark:text-slate-200 tabular-nums" style={{ bottom: barHeight + 4 }}>{value}</span>
                  )}
                  {value > 0 && (
                    <div className="w-full max-w-6 rounded-t bg-[var(--primary)]" style={{ height: barHeight }} />
                  )}
                  {hovered === i && (
                    <div className="absolute z-10 bottom-full mb-2 min-w-36 rounded-xl bg-slate-900 dark:bg-slate-700 text-white text-[11px] p-3 shadow-lg pointer-events-none">
                      <p className="font-bold mb-1">{capitalize(parseKey(d.date).toLocaleDateString('es-MX', { weekday: 'long', day: 'numeric', month: 'short' }))}</p>
                      <dl className="grid grid-cols-[1fr_auto] gap-x-3 gap-y-0.5 tabular-nums">
                        <dt>Pendientes</dt><dd className="text-right">{d.pending}</dd>
                        <dt>Atendidas</dt><dd className="text-right">{d.completed}</dd>
                        <dt>No asistió</dt><dd className="text-right">{d.noShow}</dd>
                        <dt className="text-slate-300">Canceladas</dt><dd className="text-right text-slate-300">{d.cancelled}</dd>
                      </dl>
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          <div className="grid grid-cols-7 mt-2 text-[11px] text-center">
            {week.days.map((d, i) => (
              <span key={d.date} className={d.date === todayKey ? 'font-bold text-primary' : 'text-slate-400'}>
                {d.date === todayKey ? 'Hoy' : `${DAY_LABELS[i]} ${Number(d.date.slice(8))}`}
              </span>
            ))}
          </div>
        </div>
      </div>

      {/* Vista de tabla para lectores de pantalla */}
      <table className="sr-only">
        <caption>Citas por día de la semana actual</caption>
        <thead><tr><th scope="col">Día</th><th scope="col">Citas</th><th scope="col">Pendientes</th><th scope="col">Atendidas</th><th scope="col">No asistió</th><th scope="col">Canceladas</th></tr></thead>
        <tbody>
          {week.days.map((d, i) => (
            <tr key={d.date}><th scope="row">{d.date}</th><td>{values[i]}</td><td>{d.pending}</td><td>{d.completed}</td><td>{d.noShow}</td><td>{d.cancelled}</td></tr>
          ))}
        </tbody>
      </table>
    </figure>
  );
}
