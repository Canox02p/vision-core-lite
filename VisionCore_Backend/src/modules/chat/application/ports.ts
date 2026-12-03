import type { Role } from '../../../shared/domain/role';
import type { ChatMessage } from '../domain/chat-message';
import type { ConversationView } from './chat.dto';

/** Consultas de solo lectura (CQRS ligero): la bandeja y el historial. */
export interface ChatReadModel {
    listConversations(criteria: { search?: string | undefined; limit: number }): Promise<ConversationView[]>;
    getConversation(id: string): Promise<ConversationView | null>;
    /** Mensajes en orden cronológico; `before` = id del mensaje más viejo que ya se tiene. */
    listMessages(conversationId: string, page: { before?: string | undefined; limit: number }): Promise<{ messages: ChatMessage[]; hasMore: boolean }>;
}

/**
 * Sesión del cliente del chat (no tiene cuenta). El token solo da acceso a SU
 * conversación y se firma con una llave distinta a la del personal: uno nunca
 * sirve como el otro.
 */
export interface CustomerTokenService {
    issue(conversationId: string): { token: string; expiresAt: Date };
    verify(token: string): { conversationId: string; expiresAt?: Date | undefined } | null;
}

/** Sesión del personal (la cumple el JwtTokenService de auth). */
export interface StaffSessionVerifier {
    verify(token: string): { userId: string; role: Role; expiresAt?: Date | undefined } | null;
}

export interface StaffDirectory {
    find(userId: string): Promise<{ name: string; role: Role; active: boolean } | null>;
}
