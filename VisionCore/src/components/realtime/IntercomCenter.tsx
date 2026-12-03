import { useState } from 'react';
import { BellRing, Loader2, Megaphone, X } from 'lucide-react';
import { useToast } from '@/context/ToastContext';
import { useAuth } from '@/modules/auth/application/AuthContext';
import { isClinical } from '@/modules/auth/domain/auth';
import { useRealtime } from '@/modules/realtime/application/RealtimeContext';
import type { IntercomMessage } from '@/modules/realtime/domain/protocol';

const time = (iso: string) => new Date(iso).toLocaleTimeString('es-MX', { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });

/**
 * Intercomunicador: avisos que llegan en tiempo real (Socket.IO) desde otra persona.
 * Recepción → "llegó el paciente"; consultorio responde → "que pase".
 */
export function IntercomCenter() {
  const { user } = useAuth();
  const { notifications, dismiss, sendIntercom, me } = useRealtime();
  const { toast } = useToast();
  const [busy, setBusy] = useState<string | null>(null);
  const visible = notifications.filter(n => n.from.userId !== me?.userId);
  if (visible.length === 0) return null;

  const call = async (n: IntercomMessage) => {
    setBusy(n.id);
    const result = await sendIntercom('call', n.appointment.id);
    setBusy(null);
    if (result.ok) {
      toast.success(`Se avisó a recepción: que pase ${n.appointment.patient.name}`);
      dismiss(n.id);
    } else {
      toast.error(result.message ?? 'No se pudo enviar el aviso');
    }
  };

  return (
    <div aria-live="assertive" className="fixed bottom-4 right-4 z-[60] flex flex-col gap-3 w-[min(24rem,calc(100vw-2rem))]">
      {visible.map(n => {
        const arrival = n.kind === 'arrival';
        return (
          <div key={n.id} role="alert" className={`rounded-2xl shadow-xl border p-4 bg-white dark:bg-slate-900 ${arrival ? 'border-emerald-200 dark:border-emerald-800/50' : 'border-blue-200 dark:border-blue-800/50'}`}>
            <div className="flex items-start gap-3">
              <span className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${arrival ? 'bg-emerald-100 text-emerald-600 dark:bg-emerald-900/30' : 'bg-blue-100 text-blue-600 dark:bg-blue-900/30'}`}>
                {arrival ? <BellRing size={18} aria-hidden="true" /> : <Megaphone size={18} aria-hidden="true" />}
              </span>
              <div className="flex-1 min-w-0">
                <p className="text-sm font-bold text-slate-800 dark:text-white">
                  {arrival ? `Llegó ${n.appointment.patient.name}` : `Que pase ${n.appointment.patient.name}`}
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {arrival
                    ? `Cita de las ${time(n.appointment.startsAt)}${n.appointment.practitioner ? ` con ${n.appointment.practitioner.name}` : ''} · avisó ${n.from.name}`
                    : `Lo pide ${n.from.name} · ${time(n.at)}`}
                </p>
                {arrival && isClinical(user?.role) && (
                  <button type="button" onClick={() => void call(n)} disabled={busy === n.id}
                    className="mt-3 bg-primary text-white px-3 py-1.5 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 disabled:opacity-50">
                    {busy === n.id ? <Loader2 size={13} className="animate-spin" aria-hidden="true" /> : <Megaphone size={13} aria-hidden="true" />}
                    Que pase
                  </button>
                )}
              </div>
              <button type="button" onClick={() => dismiss(n.id)} aria-label="Descartar aviso" className="p-1 rounded-lg text-slate-400 hover:text-slate-600">
                <X size={16} aria-hidden="true" />
              </button>
            </div>
          </div>
        );
      })}
    </div>
  );
}
