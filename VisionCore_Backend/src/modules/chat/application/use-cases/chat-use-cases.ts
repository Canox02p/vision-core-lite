import { ForbiddenError, NotFoundError } from '../../../../shared/domain/errors';
import type { RequestContext } from '../../../../shared/application/request-context';
import type { UseCase } from '../../../../shared/application/use-case';
import type { Clock } from '../../../../shared/application/ports/clock';
import type { IdGenerator } from '../../../../shared/application/ports/id-generator';
import type { EventBus } from '../../../../shared/application/ports/event-bus';
import { ChatMessage } from '../../domain/chat-message';
import { Conversation, type AckState, type ChatParty } from '../../domain/conversation';
import { DuplicateChatMessageError, type ChatRepository } from '../../domain/chat.repository';
import {
    toCustomerMessageView, toReceiptsView, toStaffMessageView,
    type ConversationView, type CustomerConversationView, type CustomerMessageView, type StaffMessageView,
} from '../chat.dto';
import { ChatEventNames, type ChatMessageSentEvent, type ChatReceiptsUpdatedEvent } from '../chat-events';
import type { ChatReadModel, CustomerTokenService, StaffDirectory } from '../ports';

const MESSAGES_PAGE = 50;
const MAX_CONVERSATIONS = 200;

interface ReadDeps {
    readModel: ChatReadModel;
}

const NOT_FOUND = () => new NotFoundError('Conversación no encontrada', 'CHAT_CONVERSATION_NOT_FOUND');

const loadView = async (readModel: ChatReadModel, id: string): Promise<ConversationView> => {
    const view = await readModel.getConversation(id);
    if (!view) throw NOT_FOUND();
    return view;
};

const toCustomerConversation = (c: Conversation): CustomerConversationView => ({
    id: c.id, customerName: c.customer.name, receipts: toReceiptsView(c.receipts),
});

// ── Cliente (página pública) ─────────────────────────────────────────────────

export interface StartConversationInput {
    name: string;
    phone: string;
    email?: string | null | undefined;
}

export interface StartConversationOutput {
    token: string;
    expiresAt: string;
    conversation: CustomerConversationView;
}

/** El cliente se identifica (nombre y teléfono) y recibe un token para SU conversación. */
export class StartConversation implements UseCase<StartConversationInput, StartConversationOutput> {
    constructor(private readonly deps: { chats: ChatRepository; tokens: CustomerTokenService; clock: Clock; ids: IdGenerator }) {}

    async execute(input: StartConversationInput): Promise<StartConversationOutput> {
        const conversation = Conversation.start({ id: this.deps.ids.next(), ...input }, this.deps.clock.now());
        await this.deps.chats.createConversation(conversation);
        const { token, expiresAt } = this.deps.tokens.issue(conversation.id);
        return { token, expiresAt: expiresAt.toISOString(), conversation: toCustomerConversation(conversation) };
    }
}

export interface CustomerChatOutput {
    conversation: CustomerConversationView;
    messages: CustomerMessageView[];
    hasMore: boolean;
}

export class GetCustomerChat implements UseCase<{ conversationId: string; before?: string | undefined }, CustomerChatOutput> {
    constructor(private readonly deps: ReadDeps & { chats: ChatRepository }) {}

    async execute({ conversationId, before }: { conversationId: string; before?: string | undefined }): Promise<CustomerChatOutput> {
        const conversation = await this.deps.chats.findConversation(conversationId);
        if (!conversation) throw NOT_FOUND();
        const page = await this.deps.readModel.listMessages(conversationId, { before, limit: MESSAGES_PAGE });
        return {
            conversation: toCustomerConversation(conversation),
            messages: page.messages.map(m => toCustomerMessageView(toStaffMessageView(m))),
            hasMore: page.hasMore,
        };
    }
}

// ── Personal (bandeja) ───────────────────────────────────────────────────────

/** Cualquier rol del personal atiende el chat (recepción suele contestar precios). */
export class ListConversations implements UseCase<{ ctx: RequestContext; search?: string | undefined }, ConversationView[]> {
    constructor(private readonly deps: ReadDeps) {}

    execute({ search }: { ctx: RequestContext; search?: string | undefined }): Promise<ConversationView[]> {
        return this.deps.readModel.listConversations({ search: search?.trim() || undefined, limit: MAX_CONVERSATIONS });
    }
}

export interface ConversationMessagesOutput {
    conversation: ConversationView;
    messages: StaffMessageView[];
    hasMore: boolean;
}

export class GetConversationMessages implements UseCase<{ ctx: RequestContext; conversationId: string; before?: string | undefined }, ConversationMessagesOutput> {
    constructor(private readonly deps: ReadDeps) {}

    async execute({ conversationId, before }: { ctx: RequestContext; conversationId: string; before?: string | undefined }): Promise<ConversationMessagesOutput> {
        const conversation = await loadView(this.deps.readModel, conversationId);
        const page = await this.deps.readModel.listMessages(conversationId, { before, limit: MESSAGES_PAGE });
        return { conversation, messages: page.messages.map(toStaffMessageView), hasMore: page.hasMore };
    }
}

// ── Escritura (ambos lados) ──────────────────────────────────────────────────

export type ChatAuthor =
    | { kind: 'customer'; conversationId: string }
    | { kind: 'staff'; ctx: RequestContext };

export interface SendChatMessageInput {
    author: ChatAuthor;
    conversationId: string;
    body: string;
    clientId?: string | null | undefined;
}

export class SendChatMessage implements UseCase<SendChatMessageInput, StaffMessageView> {
    constructor(private readonly deps: ReadDeps & {
        chats: ChatRepository; staff: StaffDirectory; events: EventBus; clock: Clock; ids: IdGenerator;
    }) {}

    async execute({ author, conversationId, body, clientId }: SendChatMessageInput): Promise<StaffMessageView> {
        // Defensa en profundidad: el token del cliente ya fija su conversación.
        if (author.kind === 'customer' && author.conversationId !== conversationId) {
            throw new ForbiddenError('No puedes escribir en esta conversación', 'CHAT_FORBIDDEN');
        }
        let staff: { userId: string; name: string } | null = null;
        if (author.kind === 'staff') {
            const account = await this.deps.staff.find(author.ctx.actor.userId);
            if (!account?.active) throw new ForbiddenError('Tu cuenta no puede responder mensajes', 'CHAT_FORBIDDEN');
            staff = { userId: author.ctx.actor.userId, name: account.name };
        }

        // Reintento del navegador (misma clientId): se devuelve el que ya existe.
        if (clientId) {
            const existing = await this.deps.chats.findMessageByClientId(conversationId, clientId);
            if (existing) return toStaffMessageView(existing);
        }

        const now = this.deps.clock.now();
        const message = ChatMessage.compose({
            id: this.deps.ids.next(), conversationId, body, clientId,
            ...(staff ? { sender: 'STAFF' as const, staff } : { sender: 'CUSTOMER' as const }),
        }, now);

        let saved: Conversation | null;
        try {
            saved = await this.deps.chats.mutate(conversationId, conversation => {
                conversation.record(message);
                return { message };
            });
        } catch (err) {
            if (err instanceof DuplicateChatMessageError && clientId) {
                const existing = await this.deps.chats.findMessageByClientId(conversationId, clientId);
                if (existing) return toStaffMessageView(existing);
            }
            throw err;
        }
        if (!saved) throw NOT_FOUND();

        const view = toStaffMessageView(message);
        const event: ChatMessageSentEvent = {
            name: ChatEventNames.MessageSent,
            occurredAt: now,
            actorId: staff?.userId ?? null,
            payload: { message: view, conversation: await loadView(this.deps.readModel, conversationId) },
        };
        await this.deps.events.publish([event]);
        return view;
    }
}

export interface AcknowledgeChatInput {
    reader: ChatParty;
    conversationId: string;
    state: AckState;
    /** Fecha del último mensaje que el lector tiene en pantalla (por defecto, ahora). */
    upTo?: Date | undefined;
}

/** Palomitas: "entregado" (lo recibió su dispositivo) y "leído" (lo vio). */
export class AcknowledgeChat implements UseCase<AcknowledgeChatInput, boolean> {
    constructor(private readonly deps: ReadDeps & { chats: ChatRepository; events: EventBus; clock: Clock }) {}

    async execute({ reader, conversationId, state, upTo }: AcknowledgeChatInput): Promise<boolean> {
        const now = this.deps.clock.now();
        let changed = false;
        const saved = await this.deps.chats.mutate(conversationId, conversation => {
            changed = conversation.acknowledge(reader, state, upTo ?? now, now);
        });
        if (!saved) throw NOT_FOUND();
        if (changed) {
            const event: ChatReceiptsUpdatedEvent = {
                name: ChatEventNames.ReceiptsUpdated,
                occurredAt: now,
                actorId: null,
                payload: { conversation: await loadView(this.deps.readModel, conversationId) },
            };
            await this.deps.events.publish([event]);
        }
        return changed;
    }
}

/**
 * Al conectarse alguien del personal, todo lo que escribieron los clientes
 * mientras nadie estaba queda "entregado" (dos palomitas grises).
 */
export class AcknowledgeAllDeliveredToStaff implements UseCase<void, number> {
    constructor(private readonly deps: { chats: ChatRepository; acknowledge: AcknowledgeChat }) {}

    async execute(): Promise<number> {
        const ids = await this.deps.chats.pendingStaffDelivery(MAX_CONVERSATIONS);
        let updated = 0;
        for (const conversationId of ids) {
            if (await this.deps.acknowledge.execute({ reader: 'staff', conversationId, state: 'delivered' })) updated++;
        }
        return updated;
    }
}

/** "Últ. vez hace 5 min": se guarda cuando el cliente cierra el chat. */
export class RecordCustomerSeen implements UseCase<{ conversationId: string }, Date | null> {
    constructor(private readonly deps: { chats: ChatRepository; clock: Clock }) {}

    async execute({ conversationId }: { conversationId: string }): Promise<Date | null> {
        const now = this.deps.clock.now();
        const saved = await this.deps.chats.mutate(conversationId, c => c.markCustomerSeen(now));
        return saved ? now : null;
    }
}
