import type { ChatMessage } from './chat-message';
import type { Conversation } from './conversation';

/** Lo que devuelve `change` dentro de `mutate`: opcionalmente, un mensaje a insertar. */
export interface ConversationChange {
    message?: ChatMessage | undefined;
}

/** Otro envío con el mismo `clientId` ganó la carrera (reintento del navegador). */
export class DuplicateChatMessageError extends Error {
    constructor() {
        super('Mensaje duplicado');
        this.name = 'DuplicateChatMessageError';
    }
}

export interface ChatRepository {
    findConversation(id: string): Promise<Conversation | null>;
    createConversation(conversation: Conversation): Promise<void>;
    /**
     * Carga la conversación con un bloqueo, aplica `change` y guarda la
     * conversación (y el mensaje, si `change` lo devuelve) en una sola
     * transacción. Así dos personas escribiendo a la vez, o un "leído" que
     * llega junto con un mensaje nuevo, nunca se pisan. null = no existe.
     * Lanza DuplicateChatMessageError si el clientId del mensaje ya existe.
     */
    mutate(id: string, change: (conversation: Conversation) => ConversationChange | void): Promise<Conversation | null>;
    findMessageByClientId(conversationId: string, clientId: string): Promise<ChatMessage | null>;
    /** Ids de conversaciones con mensajes del cliente que el personal aún no recibió. */
    pendingStaffDelivery(limit: number): Promise<string[]>;
}
