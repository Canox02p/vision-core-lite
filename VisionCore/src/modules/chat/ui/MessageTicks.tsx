import { AlertCircle, Check, CheckCheck, Clock3 } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { TickState } from '../domain/chat';

const LABELS: Record<TickState, string> = {
  sending: 'Enviando',
  failed: 'No se envió',
  sent: 'Enviado',
  delivered: 'Entregado',
  read: 'Leído',
};

/** ✓ enviado · ✓✓ entregado · ✓✓ azul leído (como en WhatsApp). */
export function MessageTicks({ state, onRetry }: { state: TickState; onRetry?: () => void }) {
  if (state === 'failed') {
    return (
      <button type="button" onClick={onRetry} className="inline-flex items-center gap-1 text-red-500 font-bold hover:underline">
        <AlertCircle size={13} aria-hidden="true" /> No se envió · Reintentar
      </button>
    );
  }
  const Icon = state === 'sending' ? Clock3 : state === 'sent' ? Check : CheckCheck;
  return (
    <span title={LABELS[state]} className="inline-flex">
      <Icon
        size={state === 'sending' ? 12 : 15}
        strokeWidth={2.5}
        aria-hidden="true"
        className={cn('transition-colors duration-300', state === 'read' ? 'text-blue-600 dark:text-sky-400' : 'text-slate-400 dark:text-slate-500')}
      />
      <span className="sr-only">{LABELS[state]}</span>
    </span>
  );
}
