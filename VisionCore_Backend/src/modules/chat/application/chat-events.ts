import type { DomainEvent } from '../../../shared/domain/domain-event';
import type { ConversationView, StaffMessageView } from './chat.dto';

/**
 * Eventos del chat. Los publica el caso de uso DESPUÉS de guardar; el hub del
 * WebSocket los escucha y los reparte, así REST y socket siguen un solo camino.
 */
export const ChatEventNames = {
    MessageSent: 'chat.message_sent',
    ReceiptsUpdated: 'chat.receipts_updated',
} as const;

export type ChatMessageSentEvent = DomainEvent<typeof ChatEventNames.MessageSent, {
    message: StaffMessageView;
    conversation: ConversationView;
}>;

export type ChatReceiptsUpdatedEvent = DomainEvent<typeof ChatEventNames.ReceiptsUpdated, {
    conversation: ConversationView;
}>;
