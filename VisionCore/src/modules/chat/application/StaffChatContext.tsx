import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { API_URL, SESSION_EXPIRED_EVENT, TOKEN_KEY } from '@/modules/shared/infrastructure/http-client';
import { toApiError, type ApiError } from '@/modules/shared/domain/api-error';
import { mergeReceipts, type ConversationSummary } from '../domain/chat';
import type { ChatServerMessage } from '../domain/protocol';
import { ChatSocket, resolveChatSocketUrl, type ChatSocketStatus } from '../infrastructure/chat-socket';
import { staffChatRepository } from '../infrastructure/http-chat.repository';
import { TYPING_TTL_MS, type Typer } from './usePageVisible';

export interface IncomingCustomerMessage {
  conversationId: string;
  customerName: string;
  preview: string;
}

export interface StaffChatValue {
  status: ChatSocketStatus;
  me: { userId: string; name: string } | null;
  conversations: ConversationSummary[];
  loading: boolean;
  error: ApiError | null;
  unreadTotal: number;
  online: ReadonlySet<string>;
  typing: Readonly<Record<string, Typer[]>>;
  refresh: () => Promise<void>;
  /** La bandeja avisa qué conversación tiene abierta (no se notifica la que ya se mira). */
  setActiveConversation: (id: string | null) => void;
  markRead: (conversationId: string, upTo: string) => void;
  setTyping: (conversationId: string, typing: boolean) => void;
  /** Mensajes y palomitas en crudo, para el hilo abierto. */
  onSocketMessage: (handler: (m: ChatServerMessage) => void) => () => void;
  /** Mensaje nuevo de un cliente fuera de la conversación abierta (para avisar). */
  onCustomerMessage: (handler: (m: IncomingCustomerMessage) => void) => () => void;
  /** Actualiza la ficha local tras un envío propio (antes de que llegue el eco del socket). */
  upsertConversation: (c: ConversationSummary) => void;
}

const noop = () => {};
const Ctx = createContext<StaffChatValue>({
  status: 'idle', me: null, conversations: [], loading: false, error: null, unreadTotal: 0,
  online: new Set(), typing: {},
  refresh: async () => {}, setActiveConversation: noop, markRead: noop, setTyping: noop,
  onSocketMessage: () => noop, onCustomerMessage: () => noop, upsertConversation: noop,
});

const byRecent = (a: ConversationSummary, b: ConversationSummary) =>
  new Date(b.lastMessage?.at ?? b.createdAt).getTime() - new Date(a.lastMessage?.at ?? a.createdAt).getTime();

const BASE_TITLE = 'VisionCore Lite';

/**
 * Chat del lado del personal, activo en toda la app mientras hay sesión: así
 * el contador de "Mensajes" y los avisos funcionan desde cualquier pantalla, y
 * lo que escriben los clientes se marca "entregado" en cuanto llega.
 */
export function StaffChatProvider({ enabled, children }: { enabled: boolean; children: ReactNode }) {
  const socketRef = useRef<ChatSocket | null>(null);
  const activeRef = useRef<string | null>(null);
  const socketHandlers = useRef(new Set<(m: ChatServerMessage) => void>());
  const customerHandlers = useRef(new Set<(m: IncomingCustomerMessage) => void>());
  const [status, setStatus] = useState<ChatSocketStatus>('idle');
  const [me, setMe] = useState<{ userId: string; name: string } | null>(null);
  const [conversations, setConversations] = useState<ConversationSummary[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<ApiError | null>(null);
  const [online, setOnline] = useState<ReadonlySet<string>>(new Set());
  const [typing, setTypingMap] = useState<Record<string, Typer[]>>({});

  const upsertConversation = useCallback((c: ConversationSummary) => {
    setConversations(list => {
      const existing = list.find(x => x.id === c.id);
      const merged = existing ? { ...c, receipts: mergeReceipts(existing.receipts, c.receipts) } : c;
      return [merged, ...list.filter(x => x.id !== c.id)].sort(byRecent);
    });
  }, []);

  const refresh = useCallback(async () => {
    setLoading(true);
    try {
      const list = await staffChatRepository.conversations();
      setConversations(list.sort(byRecent));
      setError(null);
    } catch (err) {
      setError(toApiError(err));
    } finally {
      setLoading(false);
    }
  }, []);

  const setTypingEntry = useCallback((conversationId: string, typer: Typer, active: boolean) => {
    setTypingMap(map => {
      const others = (map[conversationId] ?? []).filter(t => t.key !== typer.key);
      const nextList = active ? [...others, typer] : others;
      const next = { ...map };
      if (nextList.length) next[conversationId] = nextList; else delete next[conversationId];
      return next;
    });
  }, []);

  useEffect(() => {
    if (!enabled) return;
    const socket = new ChatSocket({
      url: resolveChatSocketUrl(API_URL),
      getToken: () => localStorage.getItem(TOKEN_KEY),
      onUnauthorized: () => window.dispatchEvent(new Event(SESSION_EXPIRED_EVENT)),
    });
    socketRef.current = socket;
    const offStatus = socket.onStatus(setStatus);
    const offMessage = socket.onMessage(m => {
      switch (m.type) {
        case 'welcome':
          if (m.role !== 'staff') break;
          setMe(m.user);
          setOnline(new Set(m.onlineConversationIds));
          // Lo que escribieron mientras no había nadie conectado: entregado. Y se recarga por si se perdió algo.
          socket.send({ type: 'chat.mark', state: 'delivered' });
          void refresh();
          break;
        case 'chat.message': {
          if (!m.conversation) break;
          upsertConversation(m.conversation);
          // "Entregado" lo confirma el ack de Socket.IO al recibir este evento (ver ChatSocket).
          if (m.message.sender === 'CUSTOMER') {
            setTypingEntry(m.conversation.id, { key: 'customer', name: '', from: 'customer', until: 0 }, false);
            const viewing = activeRef.current === m.conversation.id && document.visibilityState === 'visible';
            if (!viewing) {
              for (const h of customerHandlers.current) h({ conversationId: m.conversation.id, customerName: m.conversation.customer.name, preview: m.message.body });
            }
          } else if (m.message.author) {
            setTypingEntry(m.conversation.id, { key: m.message.author.userId, name: '', from: 'staff', until: 0 }, false);
          }
          break;
        }
        case 'chat.receipts':
          setConversations(list => list.map(c => c.id === m.conversationId
            ? { ...c, receipts: mergeReceipts(c.receipts, m.receipts), ...(m.unread !== undefined && { unread: m.unread }) }
            : c));
          break;
        case 'chat.typing':
          setTypingEntry(m.conversationId, {
            key: m.from === 'customer' ? 'customer' : m.userId ?? m.name, name: m.name, from: m.from, until: Date.now() + TYPING_TTL_MS,
          }, m.typing);
          break;
        case 'chat.presence':
          setOnline(set => {
            const next = new Set(set);
            if (m.online) next.add(m.conversationId); else next.delete(m.conversationId);
            return next;
          });
          if (!m.online) {
            setConversations(list => list.map(c => (c.id === m.conversationId ? { ...c, customerLastSeenAt: m.lastSeenAt } : c)));
            setTypingEntry(m.conversationId, { key: 'customer', name: '', from: 'customer', until: 0 }, false);
          }
          break;
      }
      for (const h of socketHandlers.current) h(m);
    });
    const onOnline = () => socket.reconnectNow();
    // Al cerrar la pestaña se corta ya (los clientes dejan de ver "en línea" al instante);
    // si el navegador la restaura desde su caché, se vuelve a conectar.
    const onPageHide = () => socket.stop();
    const onPageShow = (e: PageTransitionEvent) => { if (e.persisted) socket.start(); };
    window.addEventListener('online', onOnline);
    window.addEventListener('pagehide', onPageHide);
    window.addEventListener('pageshow', onPageShow);
    socket.start();
    void refresh();
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('pagehide', onPageHide);
      window.removeEventListener('pageshow', onPageShow);
      offStatus(); offMessage();
      socket.stop();
      socketRef.current = null;
      setConversations([]); setOnline(new Set()); setTypingMap({}); setMe(null); setStatus('idle');
    };
  }, [enabled, refresh, upsertConversation, setTypingEntry]);

  // "Escribiendo…" caduca solo si se perdió el aviso de que dejó de escribir.
  const hasTypers = Object.keys(typing).length > 0;
  useEffect(() => {
    if (!hasTypers) return;
    const timer = setInterval(() => {
      const now = Date.now();
      setTypingMap(map => {
        let changed = false;
        const next: Record<string, Typer[]> = {};
        for (const [id, list] of Object.entries(map)) {
          const alive = list.filter(t => t.until > now);
          if (alive.length !== list.length) changed = true;
          if (alive.length) next[id] = alive;
        }
        return changed ? next : map;
      });
    }, 1_000);
    return () => clearInterval(timer);
  }, [hasTypers]);

  const unreadTotal = useMemo(() => conversations.reduce((n, c) => n + c.unread, 0), [conversations]);

  useEffect(() => {
    if (!enabled) return;
    document.title = unreadTotal > 0 ? `(${unreadTotal}) ${BASE_TITLE}` : BASE_TITLE;
    return () => { document.title = BASE_TITLE; };
  }, [enabled, unreadTotal]);

  const setActiveConversation = useCallback((id: string | null) => { activeRef.current = id; }, []);
  const markRead = useCallback((conversationId: string, upTo: string) => {
    socketRef.current?.send({ type: 'chat.mark', conversationId, state: 'read', upTo });
  }, []);
  const setTyping = useCallback((conversationId: string, isTyping: boolean) => {
    socketRef.current?.send({ type: 'chat.typing', conversationId, typing: isTyping });
  }, []);
  const onSocketMessage = useCallback((handler: (m: ChatServerMessage) => void) => {
    socketHandlers.current.add(handler);
    return () => { socketHandlers.current.delete(handler); };
  }, []);
  const onCustomerMessage = useCallback((handler: (m: IncomingCustomerMessage) => void) => {
    customerHandlers.current.add(handler);
    return () => { customerHandlers.current.delete(handler); };
  }, []);

  const value = useMemo<StaffChatValue>(() => ({
    status, me, conversations, loading, error, unreadTotal, online, typing,
    refresh, setActiveConversation, markRead, setTyping, onSocketMessage, onCustomerMessage, upsertConversation,
  }), [status, me, conversations, loading, error, unreadTotal, online, typing,
    refresh, setActiveConversation, markRead, setTyping, onSocketMessage, onCustomerMessage, upsertConversation]);

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export const useStaffChat = (): StaffChatValue => useContext(Ctx);
