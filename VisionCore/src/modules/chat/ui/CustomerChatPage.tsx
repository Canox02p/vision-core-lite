import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { Eye, Loader2, MessageCircleMore, RotateCcw } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Spinner } from '@/components/common/Skeleton';
import { describeApiError } from '@/modules/shared/domain/api-error';
import { FormAlert, FormField, inputClass } from '@/modules/shared/ui/form';
import { useAuth } from '@/modules/auth/application/AuthContext';
import { tickState } from '../domain/chat';
import { useCustomerChat, type CustomerChat } from '../application/useCustomerChat';
import { ChatThread, type ThreadItem } from './ChatThread';
import { Composer } from './Composer';

const SUGGESTIONS = [
  '¿Qué precio tienen los lentes?',
  '¿Cuánto cuesta un examen de la vista?',
  'Quiero agendar una cita',
  '¿Cuál es su horario?',
];

function StartForm({ onStart }: { onStart: CustomerChat['start'] }) {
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
      <FormField label="Tu nombre" htmlFor="chat-name" required>
        <input id="chat-name" autoComplete="name" required className={inputClass} value={name} onChange={e => setName(e.target.value)} />
      </FormField>
      <FormField label="Teléfono" htmlFor="chat-phone" required hint="Por si se corta el chat, te podemos llamar.">
        <input id="chat-phone" type="tel" autoComplete="tel" inputMode="tel" required className={inputClass} value={phone} onChange={e => setPhone(e.target.value)} />
      </FormField>
      <FormField label="Correo (opcional)" htmlFor="chat-email">
        <input id="chat-email" type="email" autoComplete="email" className={inputClass} value={email} onChange={e => setEmail(e.target.value)} />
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

/** Página pública /chat: el cliente pregunta y la clínica responde en tiempo real. */
export function CustomerChatPage() {
  const { clinic } = useAuth();
  const chat = useCustomerChat();
  const [confirmReset, setConfirmReset] = useState(false);
  const clinicName = clinic?.name ?? 'la clínica';

  useEffect(() => {
    document.title = `Chat · ${clinic?.name ?? 'VisionCore Lite'}`;
    return () => { document.title = 'VisionCore Lite'; };
  }, [clinic?.name]);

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
    <main className="min-h-[100dvh] bg-slate-50 dark:bg-slate-950 flex sm:items-center justify-center sm:p-6">
      <div className="w-full sm:max-w-lg h-[100dvh] sm:h-[min(46rem,calc(100dvh-3rem))] bg-white dark:bg-slate-900 sm:rounded-3xl sm:border border-slate-100 dark:border-slate-800 sm:shadow-xl flex flex-col overflow-hidden">
        <header className="flex items-center gap-3 px-4 py-3 border-b border-slate-100 dark:border-slate-800">
          <span className="w-10 h-10 rounded-xl bg-primary text-white flex items-center justify-center shrink-0 shadow-lg shadow-primary/20">
            <Eye size={20} aria-hidden="true" />
          </span>
          <div className="flex-1 min-w-0">
            <h1 className="font-black text-slate-900 dark:text-white truncate">{clinic?.name ?? 'Chat'}</h1>
            {chat.phase === 'ready' ? <StatusLine chat={chat} /> : <p className="text-xs text-slate-400">Atención a clientes</p>}
          </div>
          {chat.phase === 'ready' && (
            <button type="button" onClick={() => setConfirmReset(v => !v)} title="Empezar otra conversación"
              className="p-2 rounded-xl text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800" aria-expanded={confirmReset}>
              <RotateCcw size={16} aria-hidden="true" /><span className="sr-only">Nueva conversación</span>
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
        {chat.phase === 'needs-session' && <StartForm onStart={chat.start} />}
        {chat.phase === 'ready' && (
          <>
            {chat.error && <p className="px-4 py-2 text-xs text-red-600 dark:text-red-400 bg-red-50 dark:bg-red-950/20">{describeApiError(chat.error)}</p>}
            <ChatThread items={items} typingLabel={chat.staffTyping ? `${chat.staffTyping} está escribiendo…` : null}
              hasMore={chat.hasMore} loadingOlder={chat.loadingOlder} onLoadOlder={() => void chat.loadOlder()} onAtBottomChange={chat.setAtBottom}
              className="bg-slate-50/60 dark:bg-slate-950/40"
              empty={(
                <div className="h-full flex flex-col items-center justify-center text-center gap-3 px-4">
                  <p className="text-sm text-slate-500 dark:text-slate-400">
                    Hola{firstName ? ` ${firstName}` : ''}, gracias por escribir a {clinicName}. ¿Qué te gustaría saber?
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
            <Composer onSend={chat.send} onTyping={chat.setTyping} autoFocus placeholder="Escribe tu pregunta…" />
          </>
        )}
      </div>
    </main>
  );
}
