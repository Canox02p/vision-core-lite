import { useMemo, useState, type FormEvent, type ReactNode } from 'react';
import { Eye, Loader2, MessageCircleMore, RotateCcw, Send, X } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Spinner } from '@/components/common/Skeleton';
import { describeApiError } from '@/modules/shared/domain/api-error';
import { FormAlert, FormField, inputClass } from '@/modules/shared/ui/form';
import { tickState } from '../domain/chat';
import type { CustomerChat } from '../application/useCustomerChat';
import { ChatThread, type ThreadItem } from './ChatThread';
import { Composer } from './Composer';

const SUGGESTIONS = [
  '¿Qué precio tienen los lentes?',
  '¿Cuánto cuesta un examen de la vista?',
  'Quiero agendar una cita',
  '¿Cuál es su horario?',
];

function StartForm({ onStart, idPrefix }: { onStart: CustomerChat['start']; idPrefix: string }) {
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const failure = await onStart({ name, phone, ...(email.trim() && { email: email.trim() }) });
    setBusy(false);
    if (failure) setError(describeApiError(failure));
  };

  return (
    <form onSubmit={submit} className="flex-1 overflow-y-auto p-6 space-y-4" noValidate>
      <div className="text-center space-y-1 pb-2">
        <span className="mx-auto w-12 h-12 rounded-2xl bg-primary/10 text-primary flex items-center justify-center">
          <MessageCircleMore size={24} aria-hidden="true" />
        </span>
        <h2 className="text-lg font-black text-slate-900 dark:text-white">¡Hola! ¿En qué te ayudamos?</h2>
        <p className="text-sm text-slate-500 dark:text-slate-400">Pregúntanos por precios, citas u horarios. Te respondemos aquí mismo.</p>
      </div>
      {error && <FormAlert message={error} />}
      <FormField label="Tu nombre" htmlFor={`${idPrefix}-name`} required>
        <input id={`${idPrefix}-name`} autoComplete="name" required className={inputClass} value={name} onChange={e => setName(e.target.value)} />
      </FormField>
      <FormField label="Teléfono" htmlFor={`${idPrefix}-phone`} required hint="Por si se corta el chat, te podemos llamar.">
        <input id={`${idPrefix}-phone`} type="tel" autoComplete="tel" inputMode="tel" required className={inputClass} value={phone} onChange={e => setPhone(e.target.value)} />
      </FormField>
      <FormField label="Correo (opcional)" htmlFor={`${idPrefix}-email`}>
        <input id={`${idPrefix}-email`} type="email" autoComplete="email" className={inputClass} value={email} onChange={e => setEmail(e.target.value)} />
      </FormField>
      <button type="submit" disabled={busy || name.trim().length < 2 || phone.trim().length < 7}
        className="w-full bg-primary text-white py-3 rounded-xl font-bold flex items-center justify-center gap-2 shadow-lg shadow-primary/20 disabled:opacity-50 transition-opacity">
        {busy ? <Loader2 size={18} className="animate-spin" aria-hidden="true" /> : <MessageCircleMore size={18} aria-hidden="true" />}
        Iniciar chat
      </button>
      <p className="text-[11px] text-center text-slate-400">Usamos tus datos solo para responderte. La conversación se guarda en este dispositivo.</p>
    </form>
  );
}

function StatusLine({ chat }: { chat: CustomerChat }) {
  const connecting = chat.phase === 'ready' && chat.status !== 'online';
  const [text, tone] = connecting
    ? ['Conectando…', 'amber']
    : chat.staffTyping
      ? [`${chat.staffTyping} está escribiendo…`, 'green']
      : chat.agentsOnline
        ? ['En línea', 'green']
        : ['Fuera de línea · te responderemos pronto', 'gray'];
  return (
    <p className={cn('text-xs flex items-center gap-1.5', tone === 'green' ? 'text-emerald-600 dark:text-emerald-400' : tone === 'amber' ? 'text-amber-600' : 'text-slate-400')}
      aria-live="polite">
      <span className={cn('w-2 h-2 rounded-full', tone === 'green' ? 'bg-emerald-500' : tone === 'amber' ? 'bg-amber-500 animate-pulse' : 'bg-slate-300 dark:bg-slate-600')} aria-hidden="true" />
      {text}
    </p>
  );
}

interface PanelProps {
  chat: CustomerChat;
  clinicName: string | null;
  /** Widget flotante: botón para cerrarlo. */
  onClose?: () => void;
  /** Acciones extra en el encabezado (p. ej. abrir en pantalla completa). */
  headerExtra?: ReactNode;
  /** Pregunta lista para enviar (p. ej. desde una tarjeta del catálogo). */
  suggestedQuestion?: string | null;
  onSuggestionDone?: () => void;
  /** Ids únicos si hay dos chats en la misma página. */
  idPrefix?: string;
  autoFocus?: boolean;
}

/**
 * Chat del cliente con la clínica: encabezado con estado, alta (nombre y
 * teléfono), hilo con palomitas y "escribiendo…", y caja de texto. Lo usan la
 * página /chat y el widget flotante de la página principal.
 */
export function CustomerChatPanel({ chat, clinicName, onClose, headerExtra, suggestedQuestion, onSuggestionDone, idPrefix = 'chat', autoFocus = true }: PanelProps) {
  const [confirmReset, setConfirmReset] = useState(false);

  const items = useMemo<ThreadItem[]>(() => chat.messages.map(m => {
    const mine = m.sender === 'CUSTOMER';
    return {
      key: m.clientId ?? m.id,
      mine,
      body: m.body,
      createdAt: m.createdAt,
      authorLabel: mine ? null : m.authorName,
      ...(mine && { tick: tickState(m, chat.receipts, 'staff') }),
      ...(m.local === 'failed' && m.clientId && { onRetry: () => chat.retry(m.clientId!) }),
    };
  }), [chat.messages, chat.receipts, chat.retry]);

  const firstName = chat.conversation?.customerName.split(' ')[0];

  return (
    <>
      <header className="flex items-center gap-3 px-4 py-3 border-b border-slate-100 dark:border-slate-800">
        <span className="w-10 h-10 rounded-xl bg-primary text-white flex items-center justify-center shrink-0 shadow-lg shadow-primary/20">
          <Eye size={20} aria-hidden="true" />
        </span>
        <div className="flex-1 min-w-0">
          <h2 className="font-black text-slate-900 dark:text-white truncate">{clinicName ?? 'Chat'}</h2>
          {chat.phase === 'ready' ? <StatusLine chat={chat} /> : <p className="text-xs text-slate-400">Atención a clientes</p>}
        </div>
        {chat.phase === 'ready' && (
          <button type="button" onClick={() => setConfirmReset(v => !v)} title="Empezar otra conversación"
            className="p-2 rounded-xl text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800" aria-expanded={confirmReset}>
            <RotateCcw size={16} aria-hidden="true" /><span className="sr-only">Nueva conversación</span>
          </button>
        )}
        {headerExtra}
        {onClose && (
          <button type="button" onClick={onClose} aria-label="Cerrar chat" className="p-2 rounded-xl text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800">
            <X size={18} aria-hidden="true" />
          </button>
        )}
      </header>

      {confirmReset && (
        <div className="px-4 py-3 bg-amber-50 dark:bg-amber-950/20 border-b border-amber-100 dark:border-amber-900/40 text-sm flex flex-wrap items-center gap-2">
          <span className="flex-1 text-amber-800 dark:text-amber-300">¿Empezar una conversación nueva? Esta dejará de verse en este dispositivo.</span>
          <button type="button" onClick={() => { setConfirmReset(false); chat.reset(); }} className="px-3 py-1.5 rounded-lg bg-amber-500 text-white text-xs font-bold">Sí, empezar otra</button>
          <button type="button" onClick={() => setConfirmReset(false)} className="px-3 py-1.5 rounded-lg text-xs font-bold text-slate-500 hover:bg-white/60">Cancelar</button>
        </div>
      )}

      {chat.phase === 'loading' && <div className="flex-1 flex items-center justify-center"><Spinner /></div>}
      {chat.phase === 'needs-session' && <StartForm onStart={chat.start} idPrefix={idPrefix} />}
      {chat.phase === 'ready' && (
        <>
          {chat.error && <p className="px-4 py-2 text-xs text-red-600 dark:text-red-400 bg-red-50 dark:bg-red-950/20">{describeApiError(chat.error)}</p>}
          <ChatThread items={items} typingLabel={chat.staffTyping ? `${chat.staffTyping} está escribiendo…` : null}
            hasMore={chat.hasMore} loadingOlder={chat.loadingOlder} onLoadOlder={() => void chat.loadOlder()} onAtBottomChange={chat.setAtBottom}
            className="bg-slate-50/60 dark:bg-slate-950/40"
            empty={(
              <div className="h-full flex flex-col items-center justify-center text-center gap-3 px-4">
                <p className="text-sm text-slate-500 dark:text-slate-400">
                  Hola{firstName ? ` ${firstName}` : ''}, gracias por escribir a {clinicName ?? 'la clínica'}. ¿Qué te gustaría saber?
                </p>
                <div className="flex flex-wrap justify-center gap-2">
                  {SUGGESTIONS.map(s => (
                    <button key={s} type="button" onClick={() => chat.send(s)}
                      className="px-3 py-2 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:border-primary hover:text-primary transition-colors">
                      {s}
                    </button>
                  ))}
                </div>
              </div>
            )} />
          {suggestedQuestion && (
            <div className="px-3 pt-2 bg-white dark:bg-slate-900 flex items-center gap-2 border-t border-slate-100 dark:border-slate-800">
              <button type="button" onClick={() => { chat.send(suggestedQuestion); onSuggestionDone?.(); }}
                className="flex-1 min-w-0 text-left px-3 py-2 rounded-xl bg-primary/10 text-primary text-xs font-semibold inline-flex items-center gap-2 hover:bg-primary/15">
                <Send size={14} className="shrink-0" aria-hidden="true" /> <span className="truncate">Enviar: “{suggestedQuestion}”</span>
              </button>
              <button type="button" onClick={onSuggestionDone} aria-label="Descartar sugerencia" className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800">
                <X size={14} aria-hidden="true" />
              </button>
            </div>
          )}
          <Composer onSend={chat.send} onTyping={chat.setTyping} autoFocus={autoFocus} placeholder="Escribe tu pregunta…" />
        </>
      )}
    </>
  );
}
