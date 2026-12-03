import type { Server } from 'socket.io';
import type { RequestHandler, Router } from 'express';
import type { PrismaClient } from '@prisma/client';
import type { Clock } from '../../shared/application/ports/clock';
import type { EventBus } from '../../shared/application/ports/event-bus';
import type { IdGenerator } from '../../shared/application/ports/id-generator';
import { SocketIoGateway } from '../../shared/infrastructure/socketio-gateway';
import {
    AcknowledgeAllDeliveredToStaff, AcknowledgeChat, GetConversationMessages, GetCustomerChat,
    ListConversations, RecordCustomerSeen, SendChatMessage, StartConversation,
} from './application/use-cases/chat-use-cases';
import { ChatEventNames, type ChatMessageSentEvent, type ChatReceiptsUpdatedEvent } from './application/chat-events';
import { ChatHub, type ChatPrincipal } from './application/chat-hub';
import type { ChatClientMessage, ChatServerMessage } from './application/chat-protocol';
import type { StaffSessionVerifier } from './application/ports';
import { PrismaChatRepository } from './infrastructure/prisma-chat.repository';
import { PrismaChatReadModel } from './infrastructure/prisma-chat.read-model';
import { PrismaStaffDirectory } from './infrastructure/prisma-staff-directory';
import { JwtCustomerTokenService } from './infrastructure/jwt-customer-token.service';
import { chatClientMessageSchema } from './infrastructure/chat-message.schema';
import { createCustomerAuthenticate } from './http/customer-auth.middleware';
import { CustomerChatController, StaffChatController } from './http/chat.controller';
import { createChatRouter } from './http/chat.routes';

export interface ChatModuleDeps {
    prisma: PrismaClient;
    eventBus: EventBus;
    clock: Clock;
    ids: IdGenerator;
    /** De ahí se deriva la llave (distinta) de los tokens de cliente. */
    jwtSecret: string;
    /** Valida la sesión del personal (lo cumple el servicio de tokens de auth). */
    staffSessions: StaffSessionVerifier;
    authenticateStaff: RequestHandler;
}

export function buildChatModule(deps: ChatModuleDeps): { router: Router; hub: ChatHub; attach: (io: Server) => () => Promise<void> } {
    const { prisma, eventBus: events, clock, ids } = deps;
    const chats = new PrismaChatRepository(prisma);
    const readModel = new PrismaChatReadModel(prisma);
    const staff = new PrismaStaffDirectory(prisma);
    const customerTokens = new JwtCustomerTokenService(deps.jwtSecret);

    const send = new SendChatMessage({ chats, readModel, staff, events, clock, ids });
    const acknowledge = new AcknowledgeChat({ chats, readModel, events, clock });

    // Namespace propio del chat (/chat): clientes y personal, aislado del /realtime interno.
    const gateway = new SocketIoGateway<ChatClientMessage, ChatPrincipal, ChatServerMessage>({
        namespace: '/chat', schema: chatClientMessageSchema,
    });
    const hub = new ChatHub({
        transport: gateway, staffSessions: deps.staffSessions, staff, customerTokens, chats, clock,
        acknowledge,
        acknowledgeAll: new AcknowledgeAllDeliveredToStaff({ chats, acknowledge }),
        recordSeen: new RecordCustomerSeen({ chats, clock }),
    });
    gateway.bindHub(hub);

    // REST guarda; el bus avisa; el hub reparte al instante.
    events.subscribe<ChatMessageSentEvent>(ChatEventNames.MessageSent, async e => hub.deliverMessage(e.payload));
    events.subscribe<ChatReceiptsUpdatedEvent>(ChatEventNames.ReceiptsUpdated, async e => hub.deliverReceipts(e.payload.conversation));

    const router = createChatRouter({
        customer: new CustomerChatController({
            start: new StartConversation({ chats, tokens: customerTokens, clock, ids }),
            get: new GetCustomerChat({ chats, readModel }),
            send,
        }),
        staff: new StaffChatController({
            list: new ListConversations({ readModel }),
            messages: new GetConversationMessages({ readModel }),
            send,
        }),
        authenticateStaff: deps.authenticateStaff,
        authenticateCustomer: createCustomerAuthenticate(customerTokens) as RequestHandler,
    });

    return { router, hub, attach: io => gateway.attach(io) };
}
