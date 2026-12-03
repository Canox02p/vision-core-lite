import { Prisma, type ChatConversation as ConversationRow, type PrismaClient } from '@prisma/client';
import type { ChatMessage } from '../domain/chat-message';
import { toReceiptsView, type ConversationView } from '../application/chat.dto';
import type { ChatReadModel } from '../application/ports';
import { toConversation, toMessage } from './prisma-chat.repository';

const toView = (row: ConversationRow, unread: number): ConversationView => {
    const c = toConversation(row);
    return {
        id: c.id,
        customer: c.customer,
        createdAt: c.createdAt.toISOString(),
        lastMessage: c.lastMessageAt && c.lastMessageSender
            ? { preview: c.lastMessagePreview ?? '', sender: c.lastMessageSender, at: c.lastMessageAt.toISOString() }
            : null,
        receipts: toReceiptsView(c.receipts),
        unread,
        customerLastSeenAt: c.customerLastSeenAt?.toISOString() ?? null,
    };
};

export class PrismaChatReadModel implements ChatReadModel {
    constructor(private readonly prisma: PrismaClient) {}

    async listConversations({ search, limit }: { search?: string | undefined; limit: number }): Promise<ConversationView[]> {
        const rows = await this.prisma.chatConversation.findMany({
            where: {
                // Quien solo dejó sus datos sin escribir no aparece en la bandeja.
                lastMessageAt: { not: null },
                ...(search && {
                    OR: [
                        { customerName: { contains: search, mode: 'insensitive' } },
                        { customerPhone: { contains: search } },
                        { customerEmail: { contains: search, mode: 'insensitive' } },
                    ],
                }),
            },
            orderBy: { lastMessageAt: 'desc' },
            take: limit,
        });
        const unread = await this.unreadCounts(rows.map(r => r.id));
        return rows.map(r => toView(r, unread.get(r.id) ?? 0));
    }

    async getConversation(id: string): Promise<ConversationView | null> {
        const row = await this.prisma.chatConversation.findUnique({ where: { id } });
        if (!row) return null;
        const unread = await this.unreadCounts([id]);
        return toView(row, unread.get(id) ?? 0);
    }

    async listMessages(conversationId: string, { before, limit }: { before?: string | undefined; limit: number }): Promise<{ messages: ChatMessage[]; hasMore: boolean }> {
        const rows = await this.prisma.chatMessage.findMany({
            where: { conversationId },
            orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
            take: limit + 1,
            ...(before && { cursor: { id: before }, skip: 1 }),
        });
        const page = rows.slice(0, limit).reverse();
        return { messages: page.map(toMessage), hasMore: rows.length > limit };
    }

    /** Mensajes del cliente posteriores a la marca de "leído" del personal, por conversación. */
    private async unreadCounts(ids: string[]): Promise<Map<string, number>> {
        if (ids.length === 0) return new Map();
        const rows = await this.prisma.$queryRaw<Array<{ conversationId: string; unread: bigint | number }>>`
            SELECT m."conversationId" AS "conversationId", COUNT(*) AS unread
            FROM "ChatMessage" m
            JOIN "ChatConversation" c ON c.id = m."conversationId"
            WHERE m."conversationId" IN (${Prisma.join(ids)})
              AND m.sender = 'CUSTOMER'
              AND (c."staffReadAt" IS NULL OR m."createdAt" > c."staffReadAt")
            GROUP BY m."conversationId"`;
        return new Map(rows.map(r => [r.conversationId, Number(r.unread)]));
    }
}
