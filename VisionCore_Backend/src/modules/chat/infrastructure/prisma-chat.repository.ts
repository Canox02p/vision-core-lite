import type { ChatConversation as ConversationRow, ChatMessage as MessageRow, PrismaClient } from '@prisma/client';
import { ChatMessage } from '../domain/chat-message';
import { Conversation } from '../domain/conversation';
import { DuplicateChatMessageError, type ChatRepository, type ConversationChange } from '../domain/chat.repository';

export const toConversation = (row: ConversationRow): Conversation => Conversation.restore({
    id: row.id,
    customer: { name: row.customerName, phone: row.customerPhone, email: row.customerEmail },
    createdAt: row.createdAt,
    lastMessageAt: row.lastMessageAt,
    lastMessagePreview: row.lastMessagePreview,
    lastMessageSender: row.lastMessageSender,
    lastCustomerMessageAt: row.lastCustomerMessageAt,
    lastStaffMessageAt: row.lastStaffMessageAt,
    receipts: {
        customerDeliveredAt: row.customerDeliveredAt,
        customerReadAt: row.customerReadAt,
        staffDeliveredAt: row.staffDeliveredAt,
        staffReadAt: row.staffReadAt,
    },
    customerLastSeenAt: row.customerLastSeenAt,
});

export const toMessage = (row: MessageRow): ChatMessage => ChatMessage.restore({
    id: row.id,
    conversationId: row.conversationId,
    sender: row.sender,
    staffUserId: row.staffUserId,
    staffName: row.staffName,
    body: row.body,
    clientId: row.clientId,
    createdAt: row.createdAt,
});

const conversationData = (c: Conversation) => ({
    customerName: c.customer.name,
    customerPhone: c.customer.phone,
    customerEmail: c.customer.email,
    lastMessageAt: c.lastMessageAt,
    lastMessagePreview: c.lastMessagePreview,
    lastMessageSender: c.lastMessageSender,
    lastCustomerMessageAt: c.lastCustomerMessageAt,
    lastStaffMessageAt: c.lastStaffMessageAt,
    ...c.receipts,
    customerLastSeenAt: c.customerLastSeenAt,
});

const isUniqueViolation = (err: unknown): boolean =>
    typeof err === 'object' && err !== null && (err as { code?: unknown }).code === 'P2002';

export class PrismaChatRepository implements ChatRepository {
    constructor(private readonly prisma: PrismaClient) {}

    async findConversation(id: string): Promise<Conversation | null> {
        const row = await this.prisma.chatConversation.findUnique({ where: { id } });
        return row ? toConversation(row) : null;
    }

    async createConversation(c: Conversation): Promise<void> {
        await this.prisma.chatConversation.create({ data: { id: c.id, createdAt: c.createdAt, ...conversationData(c) } });
    }

    async mutate(id: string, change: (conversation: Conversation) => ConversationChange | void): Promise<Conversation | null> {
        try {
            return await this.prisma.$transaction(async tx => {
                // Bloquea la fila: los cambios a una misma conversación se aplican uno tras otro.
                const locked = await tx.$queryRaw<Array<{ id: string }>>`SELECT id FROM "ChatConversation" WHERE id = ${id} FOR UPDATE`;
                if (locked.length === 0) return null;
                const row = await tx.chatConversation.findUniqueOrThrow({ where: { id } });
                const conversation = toConversation(row);
                const result = change(conversation);
                const message = result ? result.message : undefined;
                if (message) {
                    await tx.chatMessage.create({
                        data: {
                            id: message.id,
                            conversationId: message.conversationId,
                            sender: message.sender,
                            staffUserId: message.staffUserId,
                            staffName: message.staffName,
                            body: message.body,
                            clientId: message.clientId,
                            createdAt: message.createdAt,
                        },
                    });
                }
                await tx.chatConversation.update({ where: { id }, data: conversationData(conversation) });
                return conversation;
            });
        } catch (err) {
            if (isUniqueViolation(err)) throw new DuplicateChatMessageError();
            throw err;
        }
    }

    async findMessageByClientId(conversationId: string, clientId: string): Promise<ChatMessage | null> {
        const row = await this.prisma.chatMessage.findUnique({ where: { conversationId_clientId: { conversationId, clientId } } });
        return row ? toMessage(row) : null;
    }

    async pendingStaffDelivery(limit: number): Promise<string[]> {
        const rows = await this.prisma.$queryRaw<Array<{ id: string }>>`
            SELECT id FROM "ChatConversation"
            WHERE "lastCustomerMessageAt" IS NOT NULL
              AND ("staffDeliveredAt" IS NULL OR "staffDeliveredAt" < "lastCustomerMessageAt")
            ORDER BY "lastCustomerMessageAt" DESC
            LIMIT ${limit}`;
        return rows.map(r => r.id);
    }
}
