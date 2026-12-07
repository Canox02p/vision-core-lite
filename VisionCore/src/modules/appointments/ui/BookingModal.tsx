import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { CalendarCheck, CalendarPlus, CheckCircle2, Clock, Loader2, MessageCircleMore } from 'lucide-react';
import { cn } from '@/lib/utils';
import { ModalShell } from '@/modules/shared/ui/ModalShell';
import { FormAlert, FormField, inputClass, labelClass } from '@/modules/shared/ui/form';
import { Skeleton } from '@/components/common/Skeleton';
import { describeApiError, toApiError } from '@/modules/shared/domain/api-error';
import type { WeeklyHours } from '../domain/business-hours';
import { longDateLabel, upcomingDays, type PublicAppointmentConfirmation, type PublicBookingRepository } from '../domain/public-booking';
import { defaultPublicBookingRepository } from '../infrastructure/http-public-booking.repository';
import { usePublicAvailability } from '../application/usePublicAvailability';

const DAYS_SHOWN = 21;

interface Props {
  isOpen: boolean;
  onClose: () => void;
  /** Zona horaria y horario semanal de la clínica (de /api/clinic). */
  timezone: string;
  weeklyHours?: WeeklyHours | undefined;
  clinicName?: string | undefined;
  /** Motivo sugerido (p. ej. "Probarme el modelo Aria Redondo"). */
  initialReason?: string | undefined;
  /** Abre el chat (desde la confirmación). */
  onOpenChat?: (() => void) | undefined;
  repository?: PublicBookingRepository;
}

/**
 * Formulario rápido de cita para la página pública: día → horario libre → datos.
 * Los horarios vienen del servidor (horario de atención, duración por defecto y
 * citas existentes sin traslapes); la cita queda pendiente de que recepción la confirme.
 */
export function BookingModal({ isOpen, onClose, timezone, weeklyHours, clinicName, initialReason, onOpenChat, repository = defaultPublicBookingRepository }: Props) {
  const days = useMemo(() => upcomingDays(DAYS_SHOWN, timezone, weeklyHours), [timezone, weeklyHours, isOpen]);
  const [date, setDate] = useState<string | null>(null);
  const [time, setTime] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [reason, setReason] = useState('');
  const [website, setWebsite] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const [done, setDone] = useState<PublicAppointmentConfirmation | null>(null);
  const { availability, loading, error: loadError, reload } = usePublicAvailability(isOpen ? date : null, repository);
  const nameRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!isOpen) return;
    setDate(days.find(d => d.open)?.key ?? days[0]?.key ?? null);
    setTime(null);
    setReason(initialReason ?? '');
    setError(null);
    setDone(null);
    setWebsite('');
  }, [isOpen]); // Solo al abrir: no se reinicia mientras la persona llena el formulario.

  // Si el horario elegido ya no está libre (otra persona lo tomó), se deselecciona.
  useEffect(() => {
    if (time && availability && !availability.slots.some(s => s.time === time)) setTime(null);
  }, [availability, time]);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!date || !time) return setError('Elige un día y un horario');
    if (name.trim().length < 2) return setError('Escribe tu nombre');
    if (phone.replace(/\D/g, '').length < 7) return setError('Escribe un teléfono válido');
    setSending(true);
    setError(null);
    try {
      const confirmation = await repository.request({
        name: name.trim(), phone: phone.trim(), date, time,
        ...(email.trim() && { email: email.trim() }),
        ...(reason.trim() && { reason: reason.trim() }),
        ...(website && { website }),
      });
      setDone(confirmation);
    } catch (err) {
      const apiError = toApiError(err);
      setError(describeApiError(apiError));
      if (apiError.code === 'BOOKING_SLOT_UNAVAILABLE') { setTime(null); reload(); }
    } finally {
      setSending(false);
    }
  };

  if (done) {
    return (
      <ModalShell isOpen={isOpen} onClose={onClose} title="¡Solicitud recibida!" subtitle={clinicName} icon={<CalendarCheck size={20} aria-hidden="true" />} className="max-w-lg">
        <div className="space-y-5 text-center">
          <CheckCircle2 size={56} className="mx-auto text-emerald-500" aria-hidden="true" />
          <div className="space-y-1">
            <p className="text-lg font-black text-slate-900 dark:text-white first-letter:uppercase">{longDateLabel(done.date)} · {done.time} h</p>
            <p className="text-sm text-slate-500 dark:text-slate-400">Duración aproximada: {done.durationMinutes} min · Folio <span className="font-mono font-bold">{done.reference}</span></p>
          </div>
          <p className="text-sm text-slate-600 dark:text-slate-300 bg-slate-50 dark:bg-slate-900 rounded-2xl px-4 py-3">
            Te contactaremos al teléfono que dejaste para confirmar tu cita. Si necesitas cambiarla, escríbenos por chat.
          </p>
          <div className="flex flex-col sm:flex-row justify-center gap-2">
            {onOpenChat && (
              <button type="button" onClick={() => { onClose(); onOpenChat(); }}
                className="px-4 py-2.5 rounded-xl font-bold text-primary bg-primary/10 hover:bg-primary/15 inline-flex items-center justify-center gap-2">
                <MessageCircleMore size={18} aria-hidden="true" /> Escribirnos por chat
              </button>
            )}
            <button type="button" onClick={onClose} className="bg-primary text-white px-5 py-2.5 rounded-xl font-bold shadow-lg shadow-primary/20">Listo</button>
          </div>
        </div>
      </ModalShell>
    );
  }

  return (
    <ModalShell isOpen={isOpen} onClose={onClose} busy={sending} title="Agenda tu cita" subtitle="Elige día y hora; te confirmamos por teléfono"
      icon={<CalendarPlus size={20} aria-hidden="true" />}>
      <form onSubmit={submit} className="space-y-5" noValidate>
        {error && <FormAlert message={error} />}

        <fieldset className="space-y-2 min-w-0">
          <legend className={cn(labelClass, 'mb-2')}>1 · Día</legend>
          <div className="flex gap-2 overflow-x-auto pb-1 -mx-1 px-1 [scrollbar-width:thin]" role="radiogroup" aria-label="Día de la cita">
            {days.map(d => {
              const active = d.key === date;
              return (
                <button key={d.key} type="button" role="radio" aria-checked={active} disabled={!d.open}
                  onClick={() => { setDate(d.key); setTime(null); }}
                  className={cn('shrink-0 w-16 py-2.5 rounded-2xl border text-center transition-colors disabled:opacity-35 disabled:cursor-not-allowed',
                    active ? 'bg-primary text-white border-primary shadow-lg shadow-primary/20' : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 hover:border-primary/50')}>
                  <span className={cn('block text-[11px] font-bold capitalize', active ? 'text-white/80' : 'text-slate-400')}>{d.weekday}</span>
                  <span className="block text-lg font-black leading-tight">{d.day}</span>
                  <span className={cn('block text-[11px]', active ? 'text-white/80' : 'text-slate-400')}>{d.open ? d.month : 'cerrado'}</span>
                </button>
              );
            })}
          </div>
        </fieldset>

        <fieldset className="space-y-2 min-w-0">
          <legend className={cn(labelClass, 'mb-2')}>2 · Horario {availability?.hours && <span className="normal-case tracking-normal font-semibold">· abrimos de {availability.hours.open} a {availability.hours.close}</span>}</legend>
          {loading && !availability ? (
            <div className="grid grid-cols-4 sm:grid-cols-6 gap-2">{Array.from({ length: 12 }, (_, i) => <Skeleton key={i} className="h-10 rounded-xl" />)}</div>
          ) : loadError ? (
            <p className="text-sm text-red-600 dark:text-red-400">{describeApiError(loadError)} <button type="button" onClick={reload} className="font-bold underline">Reintentar</button></p>
          ) : availability && !availability.open ? (
            <p className="text-sm text-slate-500 dark:text-slate-400">Ese día no abrimos. Elige otro.</p>
          ) : availability && availability.slots.length === 0 ? (
            <p className="text-sm text-slate-500 dark:text-slate-400">Ya no quedan horarios libres ese día. Prueba con otro.</p>
          ) : availability ? (
            <div className="grid grid-cols-4 sm:grid-cols-6 gap-2" role="radiogroup" aria-label="Horario">
              {availability.slots.map(s => (
                <button key={s.time} type="button" role="radio" aria-checked={s.time === time} onClick={() => setTime(s.time)}
                  className={cn('py-2.5 rounded-xl border text-sm font-bold tabular-nums transition-colors',
                    s.time === time ? 'bg-primary text-white border-primary' : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:border-primary/50 hover:text-primary')}>
                  {s.time}
                </button>
              ))}
            </div>
          ) : null}
          {availability && <p className="text-[11px] text-slate-400 flex items-center gap-1"><Clock size={12} aria-hidden="true" /> Cada cita dura alrededor de {availability.durationMinutes} min.</p>}
        </fieldset>

        <fieldset className="space-y-3 min-w-0">
          <legend className={cn(labelClass, 'mb-2')}>3 · Tus datos</legend>
          <div className="grid sm:grid-cols-2 gap-3">
            <FormField label="Nombre" htmlFor="book-name" required>
              <input ref={nameRef} id="book-name" autoComplete="name" className={inputClass} value={name} maxLength={80} onChange={e => setName(e.target.value)} />
            </FormField>
            <FormField label="Teléfono" htmlFor="book-phone" required>
              <input id="book-phone" type="tel" inputMode="tel" autoComplete="tel" className={inputClass} value={phone} maxLength={25} onChange={e => setPhone(e.target.value)} />
            </FormField>
          </div>
          <div className="grid sm:grid-cols-2 gap-3">
            <FormField label="Correo (opcional)" htmlFor="book-email">
              <input id="book-email" type="email" autoComplete="email" className={inputClass} value={email} maxLength={120} onChange={e => setEmail(e.target.value)} />
            </FormField>
            <FormField label="Motivo (opcional)" htmlFor="book-reason">
              <input id="book-reason" className={inputClass} value={reason} maxLength={200} placeholder="Examen de la vista, ajuste…" onChange={e => setReason(e.target.value)} />
            </FormField>
          </div>
          {/* Trampa para bots: invisible para las personas. */}
          <div aria-hidden="true" className="absolute -left-[9999px] w-px h-px overflow-hidden">
            <label htmlFor="book-website">No llenar este campo</label>
            <input id="book-website" tabIndex={-1} autoComplete="off" value={website} onChange={e => setWebsite(e.target.value)} />
          </div>
        </fieldset>

        <div className="flex flex-col-reverse sm:flex-row sm:items-center justify-between gap-3 pt-1">
          <p className="text-[11px] text-slate-400">Usamos tus datos solo para tu cita.</p>
          <button type="submit" disabled={sending || !date || !time}
            className="bg-primary text-white px-5 py-3 rounded-xl font-bold flex items-center justify-center gap-2 shadow-lg shadow-primary/20 disabled:opacity-50">
            {sending ? <Loader2 size={18} className="animate-spin" aria-hidden="true" /> : <CalendarCheck size={18} aria-hidden="true" />}
            {time && date ? `Pedir cita · ${time} h` : 'Pedir cita'}
          </button>
        </div>
      </form>
    </ModalShell>
  );
}
