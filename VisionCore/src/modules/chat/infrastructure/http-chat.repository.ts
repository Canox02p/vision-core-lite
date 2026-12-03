import { HttpClient, defaultHttpClient } from '@/modules/shared/infrastructure/http-client';
import type { ConversationSummary, CustomerConversation, CustomerMessage, StaffMessage } from '../domain/chat';

/** Token del CLIENTE del chat (separado del token del personal). */
export const CHAT_TOKEN_KEY = 'visioncore_lite_chat_token';

export interface ThreadPage<M, C> {
  conversation: C;
  messages: M[];
  hasMore: boolean;
}

/** Bandeja del personal (usa la sesión normal). */
export class StaffChatRepository {
  constructor(private readonly http: HttpClient = defaultHttpClient) {}

  conversations(search?: string, signal?: AbortSignal): Promise<ConversationSummary[]> {
    return this.http.get('/chat/conversations', { query: { search }, ...(signal && { signal }) });
  }

  messages(conversationId: string, before?: string, signal?: AbortSignal): Promise<ThreadPage<StaffMessage, ConversationSummary>> {
    return this.http.get(`/chat/conversations/${conversationId}/messages`, { query: { before }, ...(signal && { signal }) });
  }

  send(conversationId: string, body: string, clientId: string): Promise<StaffMessage> {
    return this.http.post(`/chat/conversations/${conversationId}/messages`, { body, clientId });
  }
}

/** Página pública del cliente: su propio token y un 401 NO cierra la sesión del personal. */
export class CustomerChatRepository {
  private readonly http = new HttpClient(undefined, () => localStorage.getItem(CHAT_TOKEN_KEY), () => ({}), () => {});

  start(input: { name: string; phone: string; email?: string }): Promise<{ token: string; expiresAt: string; conversation: CustomerConversation }> {
    return this.http.post('/chat/sessions', input);
  }

  me(before?: string, signal?: AbortSignal): Promise<ThreadPage<CustomerMessage, CustomerConversation>> {
    return this.http.get('/chat/me', { query: { before }, ...(signal && { signal }) });
  }

  send(body: string, clientId: string): Promise<CustomerMessage> {
    return this.http.post('/chat/me/messages', { body, clientId });
  }
}

export const staffChatRepository = new StaffChatRepository();
export const customerChatRepository = new CustomerChatRepository();
