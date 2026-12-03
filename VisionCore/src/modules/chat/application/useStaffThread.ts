import { useCallback, useEffect, useRef, useState } from 'react';
import { toApiError, type ApiError } from '@/modules/shared/domain/api-error';
import {
  lastFrom, mergeOlder, mergeReceipts, upsertMessage, type ConversationSummary, type Shown, type StaffMessage,
} from '../domain/chat';
import { staffChatRepository } from '../infrastructure/http-chat.repository';
import { useStaffChat } from './StaffChatContext';
import { useWindowAttention } from './usePageVisible';

export interface StaffThread {
  conversation: ConversationSummary | null;
  messages: Shown<StaffMessage>[];
  loading: boolean;
  error: ApiError | null;
  hasMore: boolean;
  loadingOlder: boolean;
  loadOlder: () => Promise<void>;
  send: (body: string) => void;
  retry: (clientId: string) => void;
  /** El hilo avisa si el último mensaje está a la vista (para el "leído"). */
  setAtBottom: (atBottom: boolean) => void;
}

/** Una conversación abierta en la bandeja: historial, envío optimista y "leído". */
export function useStaffThread(conversationId: string | null): StaffThread {
  const chat = useStaffChat();
  const { onSocketMessage, markRead, me, status, upsertConversation } = chat;
  const attentive = useWindowAttention();
  const [atBottom, setAtBottom] = useState(true);
  const [conversation, setConversation] = useState<ConversationSummary | null>(null);
  const [messages, setMessages] = useState<Shown<StaffMessage>[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<ApiError | null>(null);
  const [hasMore, setHasMore] = useState(false);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const lastMarked = useRef<string | null>(null);
  const wasOnline = useRef(status === 'online');

  const load = useCallback(async (id: string, signal?: AbortSignal, silent = false) => {
    if (!silent) setLoading(true);
    try {
      const page = await staffChatRepository.messages(id, undefined, signal);
      setConversation(page.conversation);
      // Se conservan los optimistas que aún no confirma el servidor.
      setMessages(list => page.messages.reduce((acc, m) => upsertMessage(acc, m), list.filter(m => m.local && m.conversationId === id)));
      setHasMore(page.hasMore);
      setError(null);
    } catch (err) {
      if (!signal?.aborted) setError(toApiError(err));
    } finally {
      if (!signal?.aborted) setLoading(false);
    }
  }, []);

  useEffect(() => {
    setConversation(null);
    setMessages([]);
    setHasMore(false);
    lastMarked.current = null;
    if (!conversationId) return;
    const controller = new AbortController();
    void load(conversationId, controller.signal);
    return () => controller.abort();
  }, [conversationId, load]);

  // Al reconectar pudo perderse algo: se recarga en silencio.
  useEffect(() => {
    if (status === 'online' && wasOnline.current === false && conversationId) void load(conversationId, undefined, true);
    wasOnline.current = status === 'online';
  }, [status, conversationId, load]);

  // Lo que llega por el socket para esta conversación.
  useEffect(() => onSocketMessage(m => {
    if (!conversationId) return;
    if (m.type === 'chat.message' && m.conversation?.id === conversationId) {
      setMessages(list => upsertMessage(list, m.message as StaffMessage));
      setConversation(c => (c ? { ...m.conversation!, receipts: mergeReceipts(c.receipts, m.conversation!.receipts) } : m.conversation!));
    } else if (m.type === 'chat.receipts' && m.conversationId === conversationId) {
      setConversation(c => (c ? { ...c, receipts: mergeReceipts(c.receipts, m.receipts), ...(m.unread !== undefined && { unread: m.unread }) } : c));
    }
  }), [onSocketMessage, conversationId]);

  // "Leído": conversación abierta, ventana con foco y el último mensaje a la vista.
  useEffect(() => {
    if (!conversationId || !conversation || !attentive || !atBottom || status !== 'online') return;
    const latest = lastFrom(messages, 'CUSTOMER');
    if (!latest || latest === lastMarked.current) return;
    const readAt = conversation.receipts.staffReadAt;
    if (readAt && new Date(readAt).getTime() >= new Date(latest).getTime()) return;
    lastMarked.current = latest;
    markRead(conversationId, latest);
  }, [conversationId, conversation, messages, attentive, atBottom, status, markRead]);

  const deliver = useCallback(async (optimistic: Shown<StaffMessage>) => {
    try {
      const saved = await staffChatRepository.send(optimistic.conversationId, optimistic.body, optimistic.clientId!);
      setMessages(list => upsertMessage(list, saved));
    } catch {
      setMessages(list => list.map(m => (m.clientId === optimistic.clientId && m.local ? { ...m, local: 'failed' } : m)));
    }
  }, []);

  const send = useCallback((body: string) => {
    if (!conversationId) return;
    const clientId = crypto.randomUUID();
    const optimistic: Shown<StaffMessage> = {
      id: clientId, clientId, conversationId, sender: 'STAFF', author: me, body: body.trim(),
      createdAt: new Date().toISOString(), local: 'sending',
    };
    setMessages(list => upsertMessage(list, optimistic));
    if (conversation) {
      upsertConversation({ ...conversation, lastMessage: { preview: optimistic.body, sender: 'STAFF', at: optimistic.createdAt } });
    }
    void deliver(optimistic);
  }, [conversationId, me, conversation, upsertConversation, deliver]);

  const retry = useCallback((clientId: string) => {
    const failed = messages.find(m => m.clientId === clientId && m.local === 'failed');
    if (!failed) return;
    const again = { ...failed, local: 'sending' as const };
    setMessages(list => list.map(m => (m.clientId === clientId ? again : m)));
    void deliver(again);
  }, [messages, deliver]);

  const loadOlder = useCallback(async () => {
    const oldest = messages.find(m => !m.local);
    if (!conversationId || !oldest) return;
    setLoadingOlder(true);
    try {
      const page = await staffChatRepository.messages(conversationId, oldest.id);
      setMessages(list => mergeOlder(list, page.messages));
      setHasMore(page.hasMore);
    } catch (err) {
      setError(toApiError(err));
    } finally {
      setLoadingOlder(false);
    }
  }, [conversationId, messages]);

  return { conversation, messages, loading, error, hasMore, loadingOlder, loadOlder, send, retry, setAtBottom };
}
