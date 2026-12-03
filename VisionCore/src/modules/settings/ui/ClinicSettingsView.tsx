import { useEffect, useState, type FormEvent } from 'react';
import { Clock, Loader2, Save, Settings } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Skeleton } from '@/components/common/Skeleton';
import { useToast } from '@/context/ToastContext';
import { FormAlert, FormField, inputClass } from '@/modules/shared/ui/form';
import { describeApiError, toApiError } from '@/modules/shared/domain/api-error';
import { DURATIONS, TIMEZONES, WEEK_ORDER, type ClinicSettings, type DayHours, type ClinicSettingsRepository } from '../domain/clinic-settings';
import { defaultClinicSettingsRepository } from '../infrastructure/http-clinic-settings.repository';
import { useClinicSettings } from '../application/ClinicSettingsContext';

const DEFAULT_DAY: DayHours = { open: '09:00', close: '18:00' };

/** Configuración de la clínica (solo administrador). */
export function ClinicSettingsView({ repository = defaultClinicSettingsRepository }: { repository?: ClinicSettingsRepository }) {
  const { settings, setSettings } = useClinicSettings();
  const { toast } = useToast();
  const [form, setForm] = useState<ClinicSettings | null>(settings);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => { if (settings && !form) setForm(settings); }, [settings, form]);

  if (!form) return <Skeleton className="h-96 rounded-3xl" />;

  const setDay = (index: number, value: DayHours | null) =>
    setForm(f => f && { ...f, businessHours: f.businessHours.map((d, i) => (i === index ? value : d)) });

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const invalid = form.businessHours.find(d => d && d.close <= d.open);
    if (invalid) { setError('En cada día abierto, el cierre debe ser después de la apertura'); return; }
    if (form.businessHours.every(d => d === null)) { setError('La clínica debe abrir al menos un día'); return; }
    setSaving(true);
    setError(null);
    try {
      const saved = await repository.update({
        name: form.name, timezone: form.timezone,
        defaultAppointmentMinutes: form.defaultAppointmentMinutes, businessHours: form.businessHours,
      });
      setSettings(saved);
      setForm(saved);
      toast.success('Configuración guardada');
    } catch (err) {
      setError(describeApiError(toApiError(err)));
    } finally {
      setSaving(false);
    }
  };

  const timezones = TIMEZONES.some(t => t.value === form.timezone) ? TIMEZONES : [{ value: form.timezone, label: form.timezone }, ...TIMEZONES];

  return (
    <form onSubmit={submit} className="space-y-6 max-w-3xl" noValidate>
      <header>
        <h1 className="text-2xl font-black text-slate-900 dark:text-white flex items-center gap-3">
          <Settings size={24} className="text-primary" aria-hidden="true" /> Configuración
        </h1>
        <p className="text-sm text-slate-500 dark:text-slate-400">Datos de la clínica y horario de atención que usa la agenda.</p>
      </header>

      {error && <FormAlert message={error} />}

      <section className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-100 dark:border-slate-800 shadow-sm p-6 grid gap-4 sm:grid-cols-2">
        <FormField label="Nombre de la clínica" htmlFor="settings-name" required className="sm:col-span-2">
          <input id="settings-name" className={inputClass} value={form.name} maxLength={80}
            onChange={e => setForm({ ...form, name: e.target.value })} />
        </FormField>
        <FormField label="Zona horaria" htmlFor="settings-tz">
          <select id="settings-tz" className={inputClass} value={form.timezone} onChange={e => setForm({ ...form, timezone: e.target.value })}>
            {timezones.map(t => <option key={t.value} value={t.value}>{t.label}</option>)}
          </select>
        </FormField>
        <FormField label="Duración por defecto de una cita" htmlFor="settings-duration">
          <select id="settings-duration" className={inputClass} value={form.defaultAppointmentMinutes}
            onChange={e => setForm({ ...form, defaultAppointmentMinutes: Number(e.target.value) })}>
            {DURATIONS.map(m => <option key={m} value={m}>{m} minutos</option>)}
          </select>
        </FormField>
      </section>

      <section aria-labelledby="hours-heading" className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-100 dark:border-slate-800 shadow-sm p-6 space-y-4">
        <div>
          <h2 id="hours-heading" className="font-bold text-slate-800 dark:text-white flex items-center gap-2">
            <Clock size={16} className="text-primary" aria-hidden="true" /> Horario de atención
          </h2>
          <p className="text-xs text-slate-400">No se podrán agendar citas fuera de este horario.</p>
        </div>
        <ul className="divide-y divide-slate-100 dark:divide-slate-800">
          {WEEK_ORDER.map(({ index, label }) => {
            const day = form.businessHours[index] ?? null;
            const open = day !== null;
            return (
              <li key={index} className="flex flex-wrap items-center gap-3 py-3">
                <label className="flex items-center gap-3 w-40 cursor-pointer">
                  <input type="checkbox" checked={open} onChange={e => setDay(index, e.target.checked ? DEFAULT_DAY : null)}
                    className="w-4 h-4 accent-[var(--primary)]" />
                  <span className={cn('font-semibold', open ? 'text-slate-800 dark:text-white' : 'text-slate-400')}>{label}</span>
                </label>
                {open ? (
                  <div className="flex items-center gap-2 text-sm">
                    <input type="time" aria-label={`Apertura del ${label.toLowerCase()}`} className={cn(inputClass, 'w-40')} value={day.open} step={900}
                      onChange={e => setDay(index, { ...day, open: e.target.value })} />
                    <span className="text-slate-400">a</span>
                    <input type="time" aria-label={`Cierre del ${label.toLowerCase()}`} className={cn(inputClass, 'w-40')} value={day.close} step={900}
                      onChange={e => setDay(index, { ...day, close: e.target.value })} />
                  </div>
                ) : (
                  <span className="text-sm text-slate-400">Cerrado</span>
                )}
              </li>
            );
          })}
        </ul>
      </section>

      <div className="flex justify-end">
        <button type="submit" disabled={saving}
          className="bg-primary text-white px-5 py-2.5 rounded-xl font-bold flex items-center gap-2 shadow-lg shadow-primary/20 disabled:opacity-50">
          {saving ? <Loader2 size={16} className="animate-spin" aria-hidden="true" /> : <Save size={16} aria-hidden="true" />} Guardar cambios
        </button>
      </div>
    </form>
  );
}
