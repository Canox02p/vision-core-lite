import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, ExternalLink, Mail, MessagesSquare, Phone, Search, WifiOff } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Skeleton } from '@/components/common/Skeleton';
import { describeApiError } from '@/modules/shared/domain/api-error';
import { lastSeenLabel, tickState, type ConversationSummary } from '../domain/chat';
import { useStaffChat } from '../application/StaffChatContext';
import { useStaffThread } from '../application/useStaffThread';
import type { Typer } from '../application/usePageVisible';
import { ChatThread, type ThreadItem } from './ChatThread';
import { Composer } from './Composer';
import { MessageTicks } from './MessageTicks';

const listTime = (iso: string) => {
  const d = new Date(iso);
  const now = new Date();
  if (d.toDateString() === now.toDateString()) return d.toLocaleTimeString('es-MX', { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
  if (d.toDateString() === new Date(Date.now() - 86_400_000).toDateString()) return 'Ayer';
  return d.toLocaleDateString('es-MX', { day: '2-digit', month: '2-digit' });
};

const typingText = (typers: Typer[] | undefined): string | null => {
  if (!typers?.length) return null;
  const names = typers.map(t => t.name.split(' ')[0]).join(' y ');
  return `${names} ${typers.length > 1 ? 'están' : 'está'} escribiendo…`;
};

function Avatar({ name, online, size = 'md' }: { name: string; online: boolean; size?: 'md' | 'lg' }) {
  return (
    <span className="relative shrink-0" aria-hidden="true">
      <span className={cn('rounded-full bg-primary/10 text-primary font-black flex items-center justify-center', size === 'lg' ? 'w-11 h-11' : 'w-10 h-10')}>
        {name.charAt(0).toUpperCase()}
      </span>
      <span className={cn(
        'absolute -bottom-0.5 -right-0.5 w-3.5 h-3.5 rounded-full border-2 border-white dark:border-slate-900 transition-colors',
        online ? 'bg-emerald-500' : 'bg-slate-300 dark:bg-slate-600',
      )} />
    </span>
  );
}

function ConversationRow({ c, active, online, typers }: { c: ConversationSummary; active: boolean; online: boolean; typers: Typer[] | undefined }) {
  const customerTyping = typers?.some(t => t.from === 'customer');
  const fromStaff = c.lastMessage?.sender === 'STAFF';
  return (
    <Link to={`/app/mensajes/${c.id}`} aria-current={active ? 'page' : undefined}
      className={cn('flex items-center gap-3 px-4 py-3 transition-colors',
        active ? 'bg-primary/10 dark:bg-primary/15' : 'hover:bg-slate-50 dark:hover:bg-slate-800/50')}>
      <Avatar name={c.customer.name} online={online} />
      <span className="flex-1 min-w-0">
        <span className="flex items-baseline gap-2">
          <span className={cn('flex-1 truncate text-sm', c.unread ? 'font-black text-slate-900 dark:text-white' : 'font-bold text-slate-700 dark:text-slate-200')}>
            {c.customer.name}
          </span>
          {c.lastMessage && (
            <span className={cn('text-[11px] shrink-0', c.unread ? 'text-primary font-bold' : 'text-slate-400')}>{listTime(c.lastMessage.at)}</span>
          )}
        </span>
        <span className="flex items-center gap-1.5 mt-0.5">
          {customerTyping ? (
            <span className="flex-1 truncate text-xs font-semibold text-emerald-600 dark:text-emerald-400">escribiendo…</span>
          ) : (
            <>
              {fromStaff && c.lastMessage && <MessageTicks state={tickState({ createdAt: c.lastMessage.at }, c.receipts, 'customer')} />}
              <span className={cn('flex-1 truncate text-xs', c.unread ? 'text-slate-700 dark:text-slate-200 font-semibold' : 'text-slate-400')}>
                {c.lastMessage?.preview ?? 'Sin mensajes'}
              </span>
            </>
          )}
          {c.unread > 0 && (
            <span className="min-w-5 h-5 px-1.5 rounded-full bg-primary text-white text-[11px] font-black flex items-center justify-center" aria-label={`${c.unread} sin leer`}>
              {c.unread}
            </span>
          )}
        </span>
      </span>
    </Link>
  );
}

function ThreadPane({ conversationId }: { conversationId: string }) {
  const chat = useStaffChat();
  const thread = useStaffThread(conversationId);
  const summary = chat.conversations.find(c => c.id === conversationId) ?? thread.conversation;
  const online = chat.online.has(conversationId);
  const typers = chat.typing[conversationId];
  const customerTyping = typers?.some(t => t.from === 'customer');
  const receipts = thread.conversation?.receipts ?? summary?.receipts;

  const items = useMemo<ThreadItem[]>(() => thread.messages.map(m => {
    const mine = m.sender === 'STAFF';
    return {
      key: m.clientId ?? m.id,
      mine,
      body: m.body,
      createdAt: m.createdAt,
      authorLabel: mine && m.author && m.author.userId !== chat.me?.userId ? m.author.name : null,
      ...(mine && receipts && { tick: tickState(m, receipts, 'customer') }),
      ...(m.local === 'failed' && m.clientId && { onRetry: () => thread.retry(m.clientId!) }),
    };
  }), [thread.messages, receipts, chat.me?.userId, thread.retry]);

  if (!summary && thread.loading) {
    return <div className="flex-1 p-6 space-y-3">{[0, 1, 2].map(i => <Skeleton key={i} className="h-12" />)}</div>;
  }
  if (!summary) {
    return <p className="flex-1 p-6 text-sm text-red-600 dark:text-red-400 font-medium">{thread.error ? describeApiError(thread.error) : 'Conversación no encontrada'}</p>;
  }

  return (
    <>
      <header className="flex items-center gap-3 px-4 py-3 border-b border-slate-100 dark:border-slate-800">
        <Link to="/app/mensajes" className="md:hidden p-2 -ml-2 rounded-xl text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800" aria-label="Volver a la lista">
          <ArrowLeft size={18} aria-hidden="true" />
        </Link>
        <Avatar name={summary.customer.name} online={online} size="lg" />
        <div className="flex-1 min-w-0">
          <p className="font-black text-slate-900 dark:text-white truncate">{summary.customer.name}</p>
          <p className={cn('text-xs truncate', customerTyping ? 'text-emerald-600 dark:text-emerald-400 font-semibold' : online ? 'text-emerald-600 dark:text-emerald-400' : 'text-slate-400')}>
            {customerTyping ? 'escribiendo…' : online ? 'En línea' : lastSeenLabel(summary.customerLastSeenAt)}
          </p>
        </div>
        <div className="hidden sm:flex items-center gap-1">
          <a href={`tel:${summary.customer.phone.replace(/[^\d+]/g, '')}`} title={summary.customer.phone}
            className="p-2 rounded-xl text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 inline-flex items-center gap-1.5 text-xs font-semibold">
            <Phone size={15} aria-hidden="true" /> {summary.customer.phone}
          </a>
          {summary.customer.email && (
            <a href={`mailto:${summary.customer.email}`} title={summary.customer.email} aria-label={`Escribir a ${summary.customer.email}`}
              className="p-2 rounded-xl text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800">
              <Mail size={15} aria-hidden="true" />
            </a>
          )}
        </div>
      </header>
      {thread.error && thread.messages.length > 0 && (
        <p className="px-4 py-2 text-xs text-red-600 dark:text-red-400 bg-red-50 dark:bg-red-950/20">{describeApiError(thread.error)}</p>
      )}
      <ChatThread items={items} typingLabel={typingText(typers)} hasMore={thread.hasMore} loadingOlder={thread.loadingOlder}
        onLoadOlder={() => void thread.loadOlder()} onAtBottomChange={thread.setAtBottom} className="bg-slate-50/60 dark:bg-slate-950/40"
        empty={thread.loading ? <div className="space-y-3">{[0, 1].map(i => <Skeleton key={i} className="h-10 w-2/3" />)}</div> : null} />
      <Composer key={conversationId} resetKey={conversationId} autoFocus onSend={thread.send}
        onTyping={t => chat.setTyping(conversationId, t)} placeholder={`Responder a ${summary.customer.name.split(' ')[0]}…`} />
    </>
  );
}

/** Bandeja del personal: conversaciones con clientes, en tiempo real. */
export function ChatInboxView() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const chat = useStaffChat();
  const [search, setSearch] = useState('');
  const activeId = id ?? null;

  useEffect(() => {
    chat.setActiveConversation(activeId);
    return () => chat.setActiveConversation(null);
  }, [activeId, chat.setActiveConversation]);

  // En pantallas grandes, abre la conversación más reciente.
  useEffect(() => {
    if (!activeId && chat.conversations[0] && window.matchMedia('(min-width: 768px)').matches) {
      navigate(`/app/mensajes/${chat.conversations[0].id}`, { replace: true });
    }
  }, [activeId, chat.conversations, navigate]);

  const q = search.trim().toLowerCase();
  const list = q
    ? chat.conversations.filter(c => [c.customer.name, c.customer.phone, c.customer.email ?? '', c.lastMessage?.preview ?? '']
      .some(v => v.toLowerCase().includes(q)))
    : chat.conversations;
  const onlineCount = chat.conversations.filter(c => chat.online.has(c.id)).length;

  return (
    <div className="flex flex-col gap-4 h-[calc(100dvh-9.5rem)] md:h-[calc(100dvh-4rem)]">
      <header className="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
        <div>
          <h1 className="text-2xl font-black text-slate-900 dark:text-white">Mensajes</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Preguntas de clientes desde el chat de la clínica
            {onlineCount > 0 && <> · <span className="text-emerald-600 dark:text-emerald-400 font-semibold">{onlineCount} en línea</span></>}
          </p>
        </div>
        <div className="flex items-center gap-2">
          {chat.status !== 'online' && chat.status !== 'idle' && (
            <span className="inline-flex items-center gap-1.5 text-xs font-bold text-amber-600 bg-amber-50 dark:bg-amber-950/30 px-3 py-1.5 rounded-xl">
              <WifiOff size={14} aria-hidden="true" /> Reconectando…
            </span>
          )}
          <a href="/chat" target="_blank" rel="noopener" className="text-xs font-bold text-primary px-3 py-1.5 rounded-xl hover:bg-primary/10 inline-flex items-center gap-1.5">
            <ExternalLink size={14} aria-hidden="true" /> Abrir chat de clientes
          </a>
        </div>
      </header>

      <div className="flex-1 min-h-0 flex bg-white dark:bg-slate-900 rounded-3xl border border-slate-100 dark:border-slate-800 shadow-sm overflow-hidden">
        <aside className={cn('w-full md:w-80 md:border-r border-slate-100 dark:border-slate-800 flex flex-col min-h-0', activeId && 'hidden md:flex')}>
          <div className="p-3 border-b border-slate-100 dark:border-slate-800">
            <label className="relative block">
              <span className="sr-only">Buscar conversación</span>
              <Search size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" aria-hidden="true" />
              <input type="search" value={search} onChange={e => setSearch(e.target.value)} placeholder="Buscar por nombre, teléfono…"
                className="w-full pl-10 pr-3 py-2.5 rounded-2xl bg-slate-50 dark:bg-slate-800 border border-slate-100 dark:border-slate-700 text-sm focus:outline-none focus:ring-4 focus:ring-primary/10" />
            </label>
          </div>
          <div className="flex-1 overflow-y-auto">
            {chat.loading && chat.conversations.length === 0 ? (
              <div className="p-4 space-y-3">{[0, 1, 2, 3].map(i => <Skeleton key={i} className="h-12" />)}</div>
            ) : chat.error && chat.conversations.length === 0 ? (
              <p className="p-4 text-sm text-red-600 dark:text-red-400 font-medium">{describeApiError(chat.error)}</p>
            ) : list.length === 0 ? (
              <div className="p-8 text-center text-sm text-slate-400 space-y-2">
                <MessagesSquare className="mx-auto" aria-hidden="true" />
                <p>{q ? 'Ninguna conversación coincide.' : 'Aún no hay mensajes de clientes.'}</p>
              </div>
            ) : (
              <ul className="divide-y divide-slate-50 dark:divide-slate-800/60">
                {list.map(c => (
                  <li key={c.id}>
                    <ConversationRow c={c} active={c.id === activeId} online={chat.online.has(c.id)} typers={chat.typing[c.id]} />
                  </li>
                ))}
              </ul>
            )}
          </div>
        </aside>

        <section className={cn('flex-1 min-w-0 flex flex-col min-h-0', !activeId && 'hidden md:flex')} aria-label="Conversación">
          {activeId ? (
            <ThreadPane key={activeId} conversationId={activeId} />
          ) : (
            <div className="flex-1 flex flex-col items-center justify-center text-center p-8 text-slate-400 gap-2">
              <MessagesSquare size={36} aria-hidden="true" />
              <p className="font-bold text-slate-500 dark:text-slate-300">Selecciona una conversación</p>
              <p className="text-sm max-w-xs">Los clientes escriben desde el chat de la página principal o desde <code className="text-primary">/chat</code>; sus mensajes aparecen aquí al instante.</p>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
