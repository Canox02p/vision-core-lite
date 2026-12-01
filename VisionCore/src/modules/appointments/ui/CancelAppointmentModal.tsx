import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import { CalendarX, Loader2 } from 'lucide-react';
import { cn } from '@/lib/utils';
import { useToast } from '@/context/ToastContext';
import { ModalShell } from '@/modules/shared/ui/ModalShell';
import { FormField, inputClass, inputErrorClass, describedBy } from '@/modules/shared/ui/form';
import { describeApiError, isFailure, type ActionResult } from '@/modules/shared/domain/api-error';
import {
  MAX_CANCEL_REASON_LENGTH,
  MIN_CANCEL_REASON_LENGTH,
  type Appointment,
} from '../domain/appointment';
import { formatShortDateTime } from '../domain/agenda-range';

interface Props {
  /** Cita a cancelar; null = cerrado. */
  appointment: Appointment | null;
  onClose: () => void;
  onConfirm: (reason: string) => Promise<ActionResult<Appointment>>;
}

const QUICK_REASONS = [
  'El paciente solicitó cancelar',
  'El paciente reprogramará',
  'Profesional no disponible',
];

/** Cancela una cita pidiendo un motivo obligatorio (mín. 3 caracteres). */
export function CancelAppointmentModal({ appointment, onClose, onConfirm }: Props) {
  const { toast } = useToast();
  const reasonId = useId();
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const [reason, setReason] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  // Conserva la última cita para que el contenido no desaparezca durante la animación de salida.
  const lastRef = useRef<Appointment | null>(null);
  if (appointment) lastRef.current = appointment;
  const shown = appointment ?? lastRef.current;

  useEffect(() => {
    if (!appointment) return;
    setReason('');
    setError(null);
    setSubmitting(false);
  }, [appointment?.id]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!appointment || submitting) return;
    const trimmed = reason.trim();
    if (trimmed.length < MIN_CANCEL_REASON_LENGTH) {
      setError(`Escribe el motivo (mínimo ${MIN_CANCEL_REASON_LENGTH} caracteres)`);
      textareaRef.current?.focus();
      return;
    }
    setSubmitting(true);
    const result = await onConfirm(trimmed);
    setSubmitting(false);
    if (isFailure(result)) {
      toast.error(describeApiError(result.error));
      return;
    }
    toast.success('Cita cancelada');
    onClose();
  };

  const remaining = MAX_CANCEL_REASON_LENGTH - reason.length;

  return (
    <ModalShell
      isOpen={!!appointment}
      onClose={onClose}
      busy={submitting}
      title="Cancelar cita"
      subtitle={shown ? `${shown.patient.name} · ${formatShortDateTime(shown.startsAt)}` : undefined}
      icon={<CalendarX size={20} />}
      initialFocusRef={textareaRef}
      className="max-w-lg"
    >
      <form onSubmit={handleSubmit} className="space-y-5" noValidate>
        <FormField
          label="Motivo de la cancelación"
          htmlFor={reasonId}
          required
          error={error}
          hint={`${remaining} caracteres disponibles`}
        >
          <textarea
            ref={textareaRef}
            id={reasonId}
            value={reason}
            maxLength={MAX_CANCEL_REASON_LENGTH}
            placeholder="¿Por qué se cancela la cita?"
            onChange={e => {
              setReason(e.target.value);
              if (error) setError(null);
            }}
            className={cn(inputClass, 'h-24 resize-none', error && inputErrorClass)}
            required
            {...describedBy(reasonId, { hint: true, error })}
          />
        </FormField>

        <div className="flex flex-wrap gap-2" aria-label="Motivos frecuentes" role="group">
          {QUICK_REASONS.map(text => (
            <button
              key={text}
              type="button"
              onClick={() => {
                setReason(text);
                setError(null);
                textareaRef.current?.focus();
              }}
              className="px-3 py-1.5 rounded-xl text-xs font-semibold bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/30"
            >
              {text}
            </button>
          ))}
        </div>

        <p className="text-xs text-slate-400">
          La cancelación no se puede deshacer; si el paciente vuelve, agenda una cita nueva.
        </p>

        <div className="flex gap-3 pt-1">
          <button
            type="button"
            onClick={onClose}
            disabled={submitting}
            className="flex-1 py-3 bg-slate-100 dark:bg-slate-900 text-slate-600 dark:text-slate-300 font-bold rounded-2xl hover:bg-slate-200 dark:hover:bg-slate-800 transition-colors disabled:opacity-50"
          >
            Volver
          </button>
          <button
            type="submit"
            disabled={submitting}
            className="flex-1 py-3 text-white font-bold rounded-2xl shadow-lg transition-colors disabled:opacity-60 flex items-center justify-center gap-2 bg-red-500 hover:bg-red-600 shadow-red-500/30"
          >
            {submitting ? (<><Loader2 size={16} className="animate-spin" aria-hidden="true" /> Cancelando…</>) : 'Cancelar cita'}
          </button>
        </div>
      </form>
    </ModalShell>
  );
}
