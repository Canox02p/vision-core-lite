import type { ChatMessage, ChatSender } from '../domain/chat-message';
import type { Receipts } from '../domain/conversation';

export interface ReceiptsView {
    customerDeliveredAt: string | null;
    customerReadAt: string | null;
    staffDeliveredAt: string | null;
    staffReadAt: string | null;
}

/** Mensaje tal como lo ve el personal. */
export interface StaffMessageView {
    id: string;
    conversationId: string;
    sender: ChatSender;
    author: { userId: string; name: string } | null;
    body: string;
    clientId: string | null;
    createdAt: string;
}

/** Mensaje tal como lo ve el cliente: sin ids internos, solo el nombre de pila de quien responde. */
export interface CustomerMessageView {
    id: string;
    conversationId: string;
    sender: ChatSender;
    authorName: string | null;
    body: string;
    clientId: string | null;
    createdAt: string;
}

/** Conversación en la bandeja del personal. */
export interface ConversationView {
    id: string;
    customer: { name: string; phone: string; email: string | null };
    createdAt: string;
    lastMessage: { preview: string; sender: ChatSender; at: string } | null;
    receipts: ReceiptsView;
    /** Mensajes del cliente que nadie del personal ha leído. */
    unread: number;
    customerLastSeenAt: string | null;
}

/** Lo que ve el cliente de su propia conversación. */
export interface CustomerConversationView {
    id: string;
    customerName: string;
    receipts: ReceiptsView;
}

const iso = (d: Date | null): string | null => (d ? d.toISOString() : null);

export const toReceiptsView = (r: Receipts): ReceiptsView => ({
    customerDeliveredAt: iso(r.customerDeliveredAt),
    customerReadAt: iso(r.customerReadAt),
    staffDeliveredAt: iso(r.staffDeliveredAt),
    staffReadAt: iso(r.staffReadAt),
});

/** "Laura Admin" → "Laura"; "Dr. Iván Pérez" → "Dr. Iván". */
export const firstName = (fullName: string): string => {
    const [first = '', second] = fullName.trim().split(/\s+/);
    return first.endsWith('.') && second ? `${first} ${second}` : first;
};

export const toStaffMessageView = (m: ChatMessage): StaffMessageView => ({
    id: m.id,
    conversationId: m.conversationId,
    sender: m.sender,
    author: m.sender === 'STAFF' && m.staffUserId ? { userId: m.staffUserId, name: m.staffName ?? 'Personal' } : null,
    body: m.body,
    clientId: m.clientId,
    createdAt: m.createdAt.toISOString(),
});

export const toCustomerMessageView = (m: StaffMessageView): CustomerMessageView => ({
    id: m.id,
    conversationId: m.conversationId,
    sender: m.sender,
    authorName: m.author ? firstName(m.author.name) : null,
    body: m.body,
    clientId: m.clientId,
    createdAt: m.createdAt,
});
