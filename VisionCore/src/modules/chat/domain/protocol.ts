import type { ConversationSummary, CustomerMessage, Receipts, StaffMessage } from './chat';

/**
 * Copia del protocolo del chat (namespace `/chat` de Socket.IO). Debe
 * mantenerse igual a `VisionCore_Backend/src/modules/chat/application/chat-protocol.ts`.
 * Cada mensaje es un evento cuyo nombre es su `type`; el token va en el
 * handshake y `chat.message` se confirma con ack (= entregado).
 */

export type ChatClientMessage =
  | { type: 'auth'; token: string }
  | { type: 'ping'; id?: string; sentAt?: number }
  | { type: 'chat.typing'; conversationId?: string; typing: boolean }
  | { type: 'chat.mark'; conversationId?: string; state: 'delivered' | 'read'; upTo?: string };

export type ChatServerMessage =
  | { type: 'welcome'; protocol: number; connectionId: string; serverTime: string; role: 'staff'; user: { userId: string; name: string }; onlineConversationIds: string[] }
  | { type: 'welcome'; protocol: number; connectionId: string; serverTime: string; role: 'customer'; conversationId: string; agentsOnline: boolean }
  | { type: 'pong'; id?: string; sentAt?: number; serverTime: string }
  | { type: 'chat.message'; message: StaffMessage; conversation: ConversationSummary }
  | { type: 'chat.message'; message: CustomerMessage; conversation?: undefined }
  | { type: 'chat.receipts'; conversationId: string; receipts: Receipts; unread?: number }
  | { type: 'chat.typing'; conversationId: string; from: 'customer' | 'staff'; name: string; userId?: string; typing: boolean }
  | { type: 'chat.presence'; conversationId: string; online: boolean; lastSeenAt: string | null }
  | { type: 'chat.agents'; online: boolean }
  | { type: 'error'; code: string; message: string };
