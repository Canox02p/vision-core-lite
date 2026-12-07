import { useCallback, useEffect, useRef, useState } from 'react';
import { API_URL } from '@/modules/shared/infrastructure/http-client';
import { toApiError, type ApiError } from '@/modules/shared/domain/api-error';
import {
  EMPTY_RECEIPTS, lastFrom, mergeOlder, mergeReceipts, upsertMessage,
  type CustomerConversation, type CustomerMessage, type Receipts, type Shown,
} from '../domain/chat';
import { ChatSocket, resolveChatSocketUrl, type ChatSocketStatus } from '../infrastructure/chat-socket';
import { CHAT_TOKEN_KEY, customerChatRepository } from '../infrastructure/http-chat.repository';
import { TYPING_TTL_MS, usePageVisible, useWindowAttention } from './usePageVisible';

export type CustomerChatPhase = 'loading' | 'needs-session' | 'ready';

export interface CustomerChat {
  phase: CustomerChatPhase;
  status: ChatSocketStatus;
  conversation: CustomerConversation | null;
  messages: Shown<CustomerMessage>[];
  receipts: Receipts;
  agentsOnline: boolean;
  /** Nombre de quien escribe en la clínica (null = nadie). */
  staffTyping: string | null;
  hasMore: boolean;
  loadingOlder: boolean;
  error: ApiError | null;
  start: (input: { name: string; phone: string; email?: string }) => Promise<ApiError | null>;
  send: (body: string) => void;
  retry: (clientId: string) => void;
  loadOlder: () => Promise<void>;
  setTyping: (typing: boolean) => void;
  /** Olvida la conversación en este dispositivo y permite empezar otra. */
  reset: () => void;
  /** El hilo avisa si el último mensaje está a la vista (para el "leído"). */
  setAtBottom: (atBottom: boolean) => void;
}

const sessionGone = (err: ApiError) => err.status === 401 || err.code === 'CHAT_CONVERSATION_NOT_FOUND';

export interface CustomerChatOptions {
  /**
   * ¿El hilo está a la vista? En la página /chat siempre; en el widget flotante
   * solo con el panel abierto. Cerrado, lo que llega queda "entregado", no "leído".
   */
  viewing?: boolean;
}

/** Chat del lado del cliente (página pública /chat y widget de la página principal, sin cuenta). */
export function useCustomerChat({ viewing = true }: CustomerChatOptions = {}): CustomerChat {
  const [token, setToken] = useState<string | null>(() => localStorage.getItem(CHAT_TOKEN_KEY));
  const [phase, setPhase] = useState<CustomerChatPhase>(() => (localStorage.getItem(CHAT_TOKEN_KEY) ? 'loading' : 'needs-session'));
  const [status, setStatus] = useState<ChatSocketStatus>('idle');
  const [conversation, setConversation] = useState<CustomerConversation | null>(null);
  const [messages, setMessages] = useState<Shown<CustomerMessage>[]>([]);
  const [receipts, setReceipts] = useState<Receipts>(EMPTY_RECEIPTS);
  const [agentsOnline, setAgentsOnline] = useState(false);
  const [staffTyping, setStaffTyping] = useState<{ name: string; until: number } | null>(null);
  const [hasMore, setHasMore] = useState(false);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const [error, setError] = useState<ApiError | null>(null);
  const socketRef = useRef<ChatSocket | null>(null);
  const lastMark = useRef<{ state: 'delivered' | 'read'; upTo: string } | null>(null);
  const unseen = useRef(0);
  /** Mensajes que llegaron en vivo: su "entregado" ya lo confirmó el ack de Socket.IO. */
  const liveIds = useRef(new Set<string>());
  const visible = usePageVisible();
  const attentive = useWindowAttention();
  const [atBottom, setAtBottom] = useState(true);

  const reset = useCallback(() => {
    localStorage.removeItem(CHAT_TOKEN_KEY);
    setToken(null);
    setConversation(null);
    setMessages([]);
    setReceipts(EMPTY_RECEIPTS);
    setHasMore(false);
    lastMark.current = null;
    setPhase('needs-session');
  }, []);

  const load = useCallback(async (silent = false) => {
    try {
      const page = await customerChatRepository.me();
      setConversation(page.conversation);
      setReceipts(r => mergeReceipts(r, page.conversation.receipts));
      setMessages(list => page.messages.reduce((acc, m) => upsertMessage(acc, m), list.filter(m => m.local)));
      setHasMore(page.hasMore);
      setError(null);
      setPhase('ready');
    } catch (err) {
      const apiError = toApiError(err);
      if (sessionGone(apiError)) reset();
      else if (!silent) { setError(apiError); setPhase('ready'); }
    }
  }, [reset]);

  useEffect(() => {
    if (!token) return;
    void load();
  }, [token, load]);

  // Socket: mensajes al instante, "escribiendo…", "en línea" y palomitas.
  useEffect(() => {
    if (!token) return;
    const socket = new ChatSocket({ url: resolveChatSocketUrl(API_URL), getToken: () => localStorage.getItem(CHAT_TOKEN_KEY), onUnauthorized: reset });
    socketRef.current = socket;
    let reconnecting = false;
    const offStatus = socket.onStatus(s => {
      if (s === 'reconnecting') reconnecting = true;
      setStatus(s);
    });
    const offMessage = socket.onMessage(m => {
      switch (m.type) {
        case 'welcome':
          if (m.role === 'customer') setAgentsOnline(m.agentsOnline);
          lastMark.current = null; // tras reconectar se vuelve a confirmar
          if (reconnecting) { reconnecting = false; void load(true); }
          break;
        case 'chat.agents':
          setAgentsOnline(m.online);
          break;
        case 'chat.message':
          liveIds.current.add(m.message.id);
          setMessages(list => upsertMessage(list, m.message as CustomerMessage));
          if (m.message.sender === 'STAFF') {
            setStaffTyping(null);
            if (document.visibilityState !== 'visible') unseen.current++;
          }
          break;
        case 'chat.receipts':
          setReceipts(r => mergeReceipts(r, m.receipts));
          break;
        case 'chat.typing':
          if (m.from === 'staff') setStaffTyping(m.typing ? { name: m.name, until: Date.now() + TYPING_TTL_MS } : null);
          break;
      }
    });
    const onOnline = () => socket.reconnectNow();
    window.addEventListener('online', onOnline);
    socket.start();
    return () => {
      window.removeEventListener('online', onOnline);
      offStatus(); offMessage();
      socket.stop();
      socketRef.current = null;
    };
  }, [token, load, reset]);

  // "Escribiendo…" caduca si se pierde el aviso de que dejó de escribir.
  useEffect(() => {
    if (!staffTyping) return;
    const timer = setTimeout(() => setStaffTyping(null), Math.max(0, staffTyping.until - Date.now()));
    return () => clearTimeout(timer);
  }, [staffTyping]);

  // Palomitas del cliente: "leído" si está mirando el final del chat. "Entregado" lo da el
  // ack de Socket.IO al recibir cada mensaje; aquí solo se pone al día lo que llegó sin conexión.
  useEffect(() => {
    if (status !== 'online') return;
    const latest = lastFrom(messages, 'STAFF');
    if (!latest) return;
    const state = viewing && attentive && atBottom ? 'read' : 'delivered';
    if (state === 'delivered') {
      const newest = [...messages].reverse().find(m => m.sender === 'STAFF' && !m.local);
      if (newest && liveIds.current.has(newest.id)) return;
    }
    const mark = state === 'read' ? receipts.customerReadAt : receipts.customerDeliveredAt;
    if (mark && new Date(mark).getTime() >= new Date(latest).getTime()) return;
    if (lastMark.current?.state === state && lastMark.current.upTo === latest) return;
    lastMark.current = { state, upTo: latest };
    socketRef.current?.send({ type: 'chat.mark', state, upTo: latest });
  }, [messages, receipts, attentive, atBottom, status, viewing]);

  // Título de la pestaña con lo que llegó mientras no miraba.
  useEffect(() => {
    const base = document.title.replace(/^\(\d+\)\s*/, '');
    if (visible) unseen.current = 0;
    document.title = unseen.current > 0 ? `(${unseen.current}) ${base}` : base;
  }, [visible, messages]);

  const start = useCallback(async (input: { name: string; phone: string; email?: string }) => {
    try {
      const session = await customerChatRepository.start(input);
      localStorage.setItem(CHAT_TOKEN_KEY, session.token);
      setConversation(session.conversation);
      setReceipts(session.conversation.receipts);
      setMessages([]);
      setPhase('ready');
      setToken(session.token);
      return null;
    } catch (err) {
      return toApiError(err);
    }
  }, []);

  const deliver = useCallback(async (optimistic: Shown<CustomerMessage>) => {
    try {
      const saved = await customerChatRepository.send(optimistic.body, optimistic.clientId!);
      setMessages(list => upsertMessage(list, saved));
    } catch (err) {
      const apiError = toApiError(err);
      if (sessionGone(apiError)) { reset(); return; }
      setMessages(list => list.map(m => (m.clientId === optimistic.clientId && m.local ? { ...m, local: 'failed' } : m)));
    }
  }, [reset]);

  const send = useCallback((body: string) => {
    if (!conversation) return;
    const clientId = crypto.randomUUID();
    const optimistic: Shown<CustomerMessage> = {
      id: clientId, clientId, conversationId: conversation.id, sender: 'CUSTOMER', authorName: null,
      body: body.trim(), createdAt: new Date().toISOString(), local: 'sending',
    };
    setMessages(list => upsertMessage(list, optimistic));
    void deliver(optimistic);
  }, [conversation, deliver]);

  const retry = useCallback((clientId: string) => {
    const failed = messages.find(m => m.clientId === clientId && m.local === 'failed');
    if (!failed) return;
    const again = { ...failed, local: 'sending' as const };
    setMessages(list => list.map(m => (m.clientId === clientId ? again : m)));
    void deliver(again);
  }, [messages, deliver]);

  const loadOlder = useCallback(async () => {
    const oldest = messages.find(m => !m.local);
    if (!oldest) return;
    setLoadingOlder(true);
    try {
      const page = await customerChatRepository.me(oldest.id);
      setMessages(list => mergeOlder(list, page.messages));
      setHasMore(page.hasMore);
    } catch (err) {
      setError(toApiError(err));
    } finally {
      setLoadingOlder(false);
    }
  }, [messages]);

  const setTyping = useCallback((typing: boolean) => {
    socketRef.current?.send({ type: 'chat.typing', typing });
  }, []);

  return {
    phase, status, conversation, messages, receipts, agentsOnline,
    staffTyping: staffTyping?.name ?? null,
    hasMore, loadingOlder, error, start, send, retry, loadOlder, setTyping, reset, setAtBottom,
  };
}
