import type { DomainEvent } from '../../../shared/domain/domain-event';
import type { EventBus } from '../../../shared/application/ports/event-bus';
import type { RequestContext } from '../../../shared/application/request-context';
import type { Role } from '../../../shared/domain/role';
import type { ChatMessage } from '../domain/chat-message';
import { Conversation } from '../domain/conversation';
import { DuplicateChatMessageError, type ChatRepository, type ConversationChange } from '../domain/chat.repository';
import { toReceiptsView, type ConversationView } from '../application/chat.dto';
import type { ChatReadModel, StaffDirectory, StaffSessionVerifier } from '../application/ports';
import type { ChatServerMessage } from '../application/chat-protocol';
import type { ChatTransport } from '../application/chat-hub';
import { ChatHub } from '../application/chat-hub';
import {
    AcknowledgeAllDeliveredToStaff, AcknowledgeChat, RecordCustomerSeen, SendChatMessage, StartConversation,
} from '../application/use-cases/chat-use-cases';
import { JwtCustomerTokenService } from '../infrastructure/jwt-customer-token.service';

/** Ids con forma de UUID v4 (el esquema del socket los valida). */
export const uuid = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;

export const STAFF: Record<string, { name: string; role: Role; active: boolean }> = {
    laura: { name: 'Laura Admin', role: 'ADMIN', active: true },
    carla: { name: 'Carla Recepción', role: 'RECEPTIONIST', active: true },
    ivan: { name: 'Dr. Iván Pérez', role: 'OPTOMETRIST', active: true },
    baja: { name: 'Cuenta Inactiva', role: 'RECEPTIONIST', active: false },
};

export const ctxOf = (userId: string): RequestContext => ({
    actor: { userId, email: `${userId}@demo.test`, role: STAFF[userId]?.role ?? 'RECEPTIONIST' },
});

export class FakeClock {
    constructor(public t = new Date('2026-12-01T16:00:00.000Z')) {}
    now = () => new Date(this.t);
    tick(ms: number) { this.t = new Date(this.t.getTime() + ms); }
}

export class RecordingBus implements EventBus {
    readonly published: DomainEvent[] = [];
    async publish(events: readonly DomainEvent[]) { this.published.push(...events); }
    subscribe() {}
    names() { return this.published.map(e => e.name); }
}

export class InMemoryChatRepository implements ChatRepository {
    readonly conversations = new Map<string, Conversation>();
    readonly messages: ChatMessage[] = [];

    async findConversation(id: string) { return this.conversations.get(id) ?? null; }
    async createConversation(c: Conversation) { this.conversations.set(c.id, c); }
    async mutate(id: string, change: (c: Conversation) => ConversationChange | void) {
        const c = this.conversations.get(id);
        if (!c) return null;
        const message = change(c)?.message;
        if (message) {
            if (message.clientId && this.messages.some(m => m.conversationId === id && m.clientId === message.clientId)) {
                throw new DuplicateChatMessageError();
            }
            this.messages.push(message);
        }
        return c;
    }
    async findMessageByClientId(conversationId: string, clientId: string) {
        return this.messages.find(m => m.conversationId === conversationId && m.clientId === clientId) ?? null;
    }
    async pendingStaffDelivery(limit: number) {
        return [...this.conversations.values()].filter(c => c.pendingStaffDelivery).map(c => c.id).slice(0, limit);
    }
}

export class InMemoryChatReadModel implements ChatReadModel {
    constructor(private readonly repo: InMemoryChatRepository) {}

    private view(c: Conversation): ConversationView {
        const readAt = c.receipts.staffReadAt?.getTime() ?? -Infinity;
        const unread = this.repo.messages.filter(m => m.conversationId === c.id && m.sender === 'CUSTOMER' && m.createdAt.getTime() > readAt).length;
        return {
            id: c.id, customer: c.customer, createdAt: c.createdAt.toISOString(),
            lastMessage: c.lastMessageAt && c.lastMessageSender ? { preview: c.lastMessagePreview ?? '', sender: c.lastMessageSender, at: c.lastMessageAt.toISOString() } : null,
            receipts: toReceiptsView(c.receipts), unread, customerLastSeenAt: c.customerLastSeenAt?.toISOString() ?? null,
        };
    }
    async listConversations() { return [...this.repo.conversations.values()].filter(c => c.lastMessageAt).map(c => this.view(c)); }
    async getConversation(id: string) { const c = this.repo.conversations.get(id); return c ? this.view(c) : null; }
    async listMessages(conversationId: string, { limit }: { limit: number }) {
        const all = this.repo.messages.filter(m => m.conversationId === conversationId);
        return { messages: all.slice(-limit), hasMore: all.length > limit };
    }
}

export const staffDirectory: StaffDirectory = { find: async id => STAFF[id] ?? null };

/** El token del personal en pruebas es "staff:<id>". */
export const staffSessions: StaffSessionVerifier = {
    verify: token => {
        const id = token.startsWith('staff:') ? token.slice(6) : null;
        const u = id ? STAFF[id] : undefined;
        return id && u ? { userId: id, role: u.role } : null;
    },
};

export class FakeTransport implements ChatTransport {
    readonly sent: Array<{ to: string; message: ChatServerMessage; onDelivered?: (() => void) | undefined }> = [];
    readonly closed: Array<{ id: string; code: number }> = [];
    send(to: string, message: ChatServerMessage, onDelivered?: () => void) { this.sent.push({ to, message, onDelivered }); }
    /** Simula que el socket `to` confirma (ack) todo lo que se le envió pidiendo confirmación. */
    ackFrom(to: string) { for (const s of this.sent) if (s.to === to) s.onDelivered?.(); }
    close(id: string, code: number) { this.closed.push({ id, code }); }
    to(id: string, type?: ChatServerMessage['type']) { return this.sent.filter(s => s.to === id && (!type || s.message.type === type)).map(s => s.message); }
    clear() { this.sent.length = 0; }
}

/** Todo el módulo sobre dobles en memoria. */
export const buildChat = () => {
    const clock = new FakeClock();
    const bus = new RecordingBus();
    const repo = new InMemoryChatRepository();
    const readModel = new InMemoryChatReadModel(repo);
    let n = 0;
    const ids = { next: () => uuid(++n) };
    const tokens = new JwtCustomerTokenService('secreto-de-pruebas-1234567890', 3600, clock.now);
    const acknowledge = new AcknowledgeChat({ chats: repo, readModel, events: bus, clock });
    const transport = new FakeTransport();
    const hub = new ChatHub({
        transport, staffSessions, staff: staffDirectory, customerTokens: tokens, chats: repo, clock,
        acknowledge,
        acknowledgeAll: new AcknowledgeAllDeliveredToStaff({ chats: repo, acknowledge }),
        recordSeen: new RecordCustomerSeen({ chats: repo, clock }),
        logger: { warn: () => {} },
    });
    return {
        clock, bus, repo, readModel, tokens, transport, hub, acknowledge,
        start: new StartConversation({ chats: repo, tokens, clock, ids }),
        send: new SendChatMessage({ chats: repo, readModel, staff: staffDirectory, events: bus, clock, ids }),
    };
};

/** Autentica y conecta en el hub (como haría el gateway). */
export const join = async (hub: ChatHub, connectionId: string, token: string) => {
    const auth = await hub.authenticate(token);
    if (!auth.ok) throw new Error(`auth falló para ${token}`);
    hub.connect(connectionId, auth.user);
    return auth.user;
};

/** Espera a que corran las promesas sueltas (p. ej. el registro de "última vez"). */
export const flush = () => new Promise(resolve => setImmediate(resolve));
