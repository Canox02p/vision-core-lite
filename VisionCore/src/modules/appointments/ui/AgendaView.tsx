import { useMemo, useState, type ReactNode } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { CalendarDays, ChevronLeft, ChevronRight, Plus, RefreshCw, CalendarPlus, FilterX } from 'lucide-react';
import { startOfDay } from 'date-fns';
import { cn } from '@/lib/utils';
import { SelectMenu } from '@/components/common/SelectMenu';
import { Skeleton } from '@/components/common/Skeleton';
import { describeApiError } from '@/modules/shared/domain/api-error';
import type { AppointmentStatus } from '../domain/appointment';
import { STATUS_FILTERS, practitionerRoleLabel, statusesForFilter } from '../domain/appointment-status';
import {
  daysInRange,
  formatDayHeading,
  formatRangeLabel,
  groupByDay,
  isToday,
  rangeFor,
  shiftAnchor,
  type AgendaDay,
  type AgendaViewMode,
} from '../domain/agenda-range';
import type { AppointmentRepository } from '../domain/appointment.repository';
import { useAppointments } from '../application/useAppointments';
import { useEligiblePractitioners } from '../application/useEligiblePractitioners';
import { defaultAppointmentRepository } from '../infrastructure/http-appointment.repository';
import { AppointmentCard } from './AppointmentCard';
import { useAppointmentWorkflow } from './useAppointmentWorkflow';
import { useNow } from './useNow';
import { WeekCalendar } from './WeekCalendar';
import { useAgendaConfig } from '../application/AgendaConfigContext';

const VIEW_STORAGE_KEY = 'visioncore_agenda_view';

const loadViewMode = (): AgendaViewMode => {
  try {
    const saved = localStorage.getItem(VIEW_STORAGE_KEY);
    return saved === 'week' || saved === 'calendar' ? saved : 'day';
  } catch {
    return 'day';
  }
};

const saveViewMode = (mode: AgendaViewMode) => {
  try {
    localStorage.setItem(VIEW_STORAGE_KEY, mode);
  } catch {
    /* almacenamiento no disponible: no pasa nada */
  }
};

const VIEW_OPTIONS: { value: AgendaViewMode; label: string }[] = [
  { value: 'day', label: 'Día' },
  { value: 'week', label: 'Semana' },
  { value: 'calendar', label: 'Calendario' },
];

const SUMMARY: { label: string; statuses: AppointmentStatus[]; dot: string }[] = [
  { label: 'Pendientes', statuses: ['SCHEDULED', 'CONFIRMED'], dot: 'bg-blue-500' },
  { label: 'Atendidas', statuses: ['COMPLETED'], dot: 'bg-violet-500' },
  { label: 'Canceladas / no asistió', statuses: ['CANCELLED', 'NO_SHOW'], dot: 'bg-red-400' },
];

interface Props {
  /** Inyección para pruebas; por defecto, el adaptador HTTP. */
  repository?: AppointmentRepository;
}

export function AgendaView({ repository = defaultAppointmentRepository }: Props) {
  const reduceMotion = useReducedMotion();
  const now = useNow();
  const config = useAgendaConfig();
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const [mode, setMode] = useState<AgendaViewMode>(loadViewMode);
  const [anchor, setAnchor] = useState<Date>(() => startOfDay(new Date()));
  const [practitionerId, setPractitionerId] = useState('');
  const [statusFilter, setStatusFilter] = useState('');

  const range = useMemo(() => rangeFor(mode, anchor), [mode, anchor]);
  const from = range.from.toISOString();
  const to = range.to.toISOString();
  const statuses = useMemo(() => statusesForFilter(statusFilter), [statusFilter]);

  const agenda = useAppointments({ from, to, practitionerId, statuses }, repository);
  const practitionersQuery = useEligiblePractitioners(repository);

  const workflow = useAppointmentWorkflow({
    controller: agenda,
    practitioners: practitionersQuery.practitioners,
    practitionersLoading: practitionersQuery.loading,
    repository,
  });

  const days = useMemo(() => groupByDay(agenda.appointments, daysInRange(range)), [agenda.appointments, range]);
  const filtersActive = !!practitionerId || !!statusFilter;
  const total = agenda.appointments.length;
  const todayStart = startOfDay(now);
  const rangeIncludesToday = range.from <= now && now < range.to;

  const changeMode = (next: AgendaViewMode) => {
    setMode(next);
    saveViewMode(next);
  };

  const practitionerOptions = useMemo(() => [
    { value: '', label: 'Todos los profesionales' },
    ...practitionersQuery.practitioners.map(p => {
      const roleLabel = practitionerRoleLabel(p.role);
      return { value: p.id, label: roleLabel ? `${p.name} · ${roleLabel}` : p.name };
    }),
  ], [practitionersQuery.practitioners]);

  const statusOptions = STATUS_FILTERS.map(f => ({ value: f.value, label: f.label }));

  const clearFilters = () => {
    setPractitionerId('');
    setStatusFilter('');
  };

  const canScheduleOn = (date: Date) => date >= todayStart;

  const renderDay = (day: AgendaDay) => {
    const today = isToday(day.date, now);
    const headingId = `agenda-day-${day.key}`;
    const count = day.appointments.length;

    if (count === 0) {
      // En semana: fila compacta para el día sin citas.
      return (
        <section
          key={day.key}
          aria-labelledby={headingId}
          className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-100 dark:border-slate-800 px-5 py-3 flex items-center justify-between gap-3"
        >
          <h3 id={headingId} className="text-sm font-bold text-slate-500 dark:text-slate-400 flex items-center gap-2">
            {formatDayHeading(day.date)}
            {today && <TodayPill />}
          </h3>
          <div className="flex items-center gap-3">
            <span className="text-xs text-slate-400">Sin citas</span>
            {canScheduleOn(day.date) && (
              <AddOnDayButton onClick={() => workflow.openCreate(day.date)} label={formatDayHeading(day.date)} />
            )}
          </div>
        </section>
      );
    }

    return (
      <section
        key={day.key}
        aria-labelledby={headingId}
        className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-100 dark:border-slate-800 shadow-sm overflow-hidden"
      >
        <header className="flex items-center justify-between gap-3 px-5 py-3 border-b border-slate-100 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-800/30">
          <h3 id={headingId} className="text-sm font-bold text-slate-700 dark:text-slate-200 flex items-center gap-2">
            {formatDayHeading(day.date)}
            {today && <TodayPill />}
          </h3>
          <div className="flex items-center gap-3">
            <span className="text-[10px] font-black uppercase tracking-widest text-slate-400">
              {count} {count === 1 ? 'cita' : 'citas'}
            </span>
            {canScheduleOn(day.date) && (
              <AddOnDayButton onClick={() => workflow.openCreate(day.date)} label={formatDayHeading(day.date)} />
            )}
          </div>
        </header>
        <ul className="divide-y divide-slate-100 dark:divide-slate-800">
          {day.appointments.map(a => (
            <AppointmentCard
              key={a.id}
              appointment={a}
              now={now}
              pending={agenda.pendingIds.has(a.id)}
              onAction={workflow.handleAction}
            />
          ))}
        </ul>
      </section>
    );
  };

  const renderBody = () => {
    if (agenda.loading) return <AgendaSkeleton rows={mode === 'day' ? 4 : 3} />;

    if (agenda.error && total === 0) {
      return (
        <div role="alert" className="flex items-center justify-between gap-4 bg-red-50 dark:bg-red-900/10 border border-red-200 dark:border-red-800/30 rounded-2xl px-5 py-4">
          <p className="text-sm text-red-600 dark:text-red-400 font-medium">{describeApiError(agenda.error)}</p>
          <button
            type="button"
            onClick={() => agenda.reload()}
            className="flex items-center gap-2 text-xs font-bold text-red-600 dark:text-red-400 hover:underline flex-shrink-0"
          >
            <RefreshCw size={13} aria-hidden="true" /> Reintentar
          </button>
        </div>
      );
    }

    // Calendario: la cuadrícula se muestra aunque no haya citas (sirve para agendar).
    if (mode === 'calendar') {
      const selected = agenda.appointments.find(a => a.id === selectedId) ?? null;
      return (
        <div className="space-y-4">
          <WeekCalendar
            days={daysInRange(range)}
            appointments={agenda.appointments}
            businessHours={config.businessHours}
            now={now}
            selectedId={selected?.id ?? null}
            onSelect={a => setSelectedId(a.id)}
            onCreateAt={start => workflow.openCreate(start)}
          />
          {selected && (
            <section aria-label="Cita seleccionada" className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-100 dark:border-slate-800 shadow-sm overflow-hidden">
              <ul>
                <AppointmentCard
                  appointment={selected}
                  now={now}
                  showDate
                  pending={agenda.pendingIds.has(selected.id)}
                  onAction={workflow.handleAction}
                />
              </ul>
            </section>
          )}
        </div>
      );
    }

    if (total === 0) {
      const pastOnly = range.to <= todayStart;
      return (
        <EmptyAgenda
          filtered={filtersActive}
          title={
            filtersActive
              ? 'Sin citas con estos filtros'
              : mode === 'day'
                ? pastOnly ? 'No hubo citas este día' : 'No hay citas para este día'
                : pastOnly ? 'No hubo citas esta semana' : 'No hay citas esta semana'
          }
          description={
            filtersActive
              ? 'Prueba con otro profesional o estado.'
              : pastOnly
                ? 'Usa las flechas para revisar otros días.'
                : 'Cuando agendes una cita, aparecerá aquí ordenada por hora.'
          }
          onClear={filtersActive ? clearFilters : undefined}
          onCreate={!filtersActive && !pastOnly ? () => workflow.openCreate(mode === 'day' ? anchor : undefined) : undefined}
        />
      );
    }

    return <div className="space-y-3">{days.map(renderDay)}</div>;
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-800 dark:text-white flex items-center gap-3">
            <CalendarDays size={24} className="text-primary" aria-hidden="true" /> Agenda
          </h1>
          <p className="text-slate-500 dark:text-slate-400">Citas de tu óptica por día o por semana.</p>
        </div>
        <button
          type="button"
          onClick={() => workflow.openCreate(mode === 'day' && anchor >= todayStart ? anchor : undefined)}
          className="bg-primary text-white px-5 py-2.5 rounded-xl font-bold flex items-center gap-2 shadow-lg shadow-primary/20 hover:scale-105 active:scale-95 transition-transform self-start md:self-auto focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-primary/30"
        >
          <Plus size={20} aria-hidden="true" />
          Nueva cita
        </button>
      </div>

      {/* ── Barra de navegación y filtros ── */}
      <div className="bg-white dark:bg-slate-900 p-4 rounded-2xl shadow-sm border border-slate-100 dark:border-slate-800 flex flex-col xl:flex-row xl:items-center gap-4">
        <div className="flex flex-wrap items-center gap-3 flex-1 min-w-0">
          <div role="group" aria-label="Vista de la agenda" className="inline-flex p-1 rounded-xl bg-slate-50 dark:bg-slate-800">
            {VIEW_OPTIONS.map(opt => {
              const active = mode === opt.value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  aria-pressed={active}
                  onClick={() => changeMode(opt.value)}
                  className={cn(
                    'px-4 py-2 rounded-lg text-sm font-bold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/30',
                    active
                      ? 'bg-white dark:bg-slate-900 text-primary shadow-sm'
                      : 'text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-200',
                  )}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-1">
            <NavButton label={mode === 'day' ? 'Día anterior' : 'Semana anterior'} onClick={() => setAnchor(a => shiftAnchor(mode, a, -1))}>
              <ChevronLeft size={18} aria-hidden="true" />
            </NavButton>
            <button
              type="button"
              onClick={() => setAnchor(startOfDay(new Date()))}
              disabled={rangeIncludesToday}
              className="px-3 py-2 rounded-xl text-sm font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40 disabled:hover:bg-transparent transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/30"
            >
              Hoy
            </button>
            <NavButton label={mode === 'day' ? 'Día siguiente' : 'Semana siguiente'} onClick={() => setAnchor(a => shiftAnchor(mode, a, 1))}>
              <ChevronRight size={18} aria-hidden="true" />
            </NavButton>
          </div>

          <h2 className="text-base font-bold text-slate-800 dark:text-white min-w-0 truncate" aria-live="polite">
            {formatRangeLabel(mode, range)}
          </h2>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <SelectMenu
            value={practitionerId}
            onChange={setPractitionerId}
            options={practitionerOptions}
            ariaLabel="Filtrar por profesional"
            disabled={practitionersQuery.loading}
          />
          <SelectMenu
            value={statusFilter}
            onChange={setStatusFilter}
            options={statusOptions}
            ariaLabel="Filtrar por estado"
          />
          <button
            type="button"
            onClick={() => agenda.reload({ silent: true })}
            disabled={agenda.loading || agenda.refreshing}
            aria-label="Actualizar agenda"
            title="Actualizar"
            className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800 text-slate-500 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700 disabled:opacity-50 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/30"
          >
            <RefreshCw size={16} className={agenda.refreshing ? 'animate-spin' : undefined} aria-hidden="true" />
          </button>
        </div>
      </div>

      {/* ── Resumen del rango ── */}
      {!agenda.loading && total > 0 && (
        <div className="flex flex-wrap items-center gap-x-5 gap-y-2 px-1 text-sm" aria-label="Resumen del periodo">
          <span className="font-bold text-slate-700 dark:text-slate-200">
            {total} {total === 1 ? 'cita' : 'citas'}
          </span>
          {SUMMARY.map(s => {
            const n = agenda.appointments.filter(a => s.statuses.includes(a.status)).length;
            if (n === 0) return null;
            return (
              <span key={s.label} className="inline-flex items-center gap-2 text-slate-500 dark:text-slate-400">
                <span className={cn('w-2 h-2 rounded-full', s.dot)} aria-hidden="true" />
                {n} {s.label.toLowerCase()}
              </span>
            );
          })}
          {agenda.error && (
            <span className="text-xs font-medium text-red-500">No se pudo actualizar: {agenda.error.message}</span>
          )}
        </div>
      )}

      <motion.div
        key={`${from}-${practitionerId}-${statusFilter}`}
        initial={{ opacity: 0, y: reduceMotion ? 0 : 6 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: reduceMotion ? 0.15 : 0.25, ease: [0.23, 1, 0.32, 1] }}
      >
        {renderBody()}
      </motion.div>

      {workflow.dialogs}
    </div>
  );
}

function TodayPill() {
  return (
    <span className="text-[9px] font-black uppercase tracking-widest bg-primary/10 text-primary px-2 py-0.5 rounded-full">Hoy</span>
  );
}

function NavButton({ label, onClick, children }: { label: string; onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      title={label}
      className="p-2 rounded-xl text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/30"
    >
      {children}
    </button>
  );
}

function AddOnDayButton({ onClick, label }: { onClick: () => void; label: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={`Agendar cita el ${label}`}
      title="Agendar cita este día"
      className="p-1.5 rounded-lg text-slate-400 hover:text-primary hover:bg-primary/5 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/30"
    >
      <Plus size={16} aria-hidden="true" />
    </button>
  );
}

function AgendaSkeleton({ rows }: { rows: number }) {
  return (
    <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-100 dark:border-slate-800 shadow-sm overflow-hidden" aria-busy="true">
      <span className="sr-only" role="status">Cargando agenda…</span>
      <div className="px-5 py-4 border-b border-slate-100 dark:border-slate-800">
        <Skeleton className="h-4 w-48 rounded-lg" />
      </div>
      <div className="divide-y divide-slate-100 dark:divide-slate-800">
        {Array.from({ length: rows }, (_, i) => (
          <div key={i} className="flex items-start gap-4 p-5">
            <div className="w-24 space-y-2">
              <Skeleton className="h-5 w-14 rounded-lg" />
              <Skeleton className="h-3 w-20 rounded-lg" />
            </div>
            <div className="flex-1 space-y-2">
              <Skeleton className="h-4 w-2/5 rounded-lg" />
              <Skeleton className="h-3 w-3/5 rounded-lg" />
            </div>
            <Skeleton className="hidden md:block h-8 w-40 rounded-xl" />
          </div>
        ))}
      </div>
    </div>
  );
}

function EmptyAgenda({ title, description, filtered, onClear, onCreate }: {
  title: string;
  description: string;
  filtered: boolean;
  onClear?: () => void;
  onCreate?: () => void;
}) {
  const Icon = filtered ? FilterX : CalendarDays;
  return (
    <div className="bg-white dark:bg-slate-900 p-12 rounded-3xl border border-dashed border-slate-200 dark:border-slate-800 text-center">
      <div className="w-16 h-16 rounded-2xl bg-slate-100 dark:bg-slate-800 flex items-center justify-center mx-auto mb-4">
        <Icon size={28} className="text-slate-300 dark:text-slate-600" aria-hidden="true" />
      </div>
      <h3 className="font-bold text-slate-700 dark:text-slate-200">{title}</h3>
      <p className="text-sm text-slate-400 mt-1 max-w-sm mx-auto">{description}</p>
      <div className="mt-5 flex justify-center gap-3">
        {onClear && (
          <button
            type="button"
            onClick={onClear}
            className="px-5 py-2.5 rounded-xl text-sm font-bold text-slate-600 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors"
          >
            Limpiar filtros
          </button>
        )}
        {onCreate && (
          <button
            type="button"
            onClick={onCreate}
            className="inline-flex items-center gap-2 px-5 py-2.5 bg-primary text-white font-bold rounded-xl shadow-lg shadow-primary/20 hover:scale-105 transition-transform"
          >
            <CalendarPlus size={16} aria-hidden="true" /> Agendar cita
          </button>
        )}
      </div>
    </div>
  );
}
