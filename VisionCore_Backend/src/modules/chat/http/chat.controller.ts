import type { Response } from 'express';
import { parseOrThrow } from '../../../shared/http/validate';
import { toRequestContext, type AuthenticatedRequest } from '../../../shared/http/authenticated-request';
import { toCustomerMessageView } from '../application/chat.dto';
import type {
    GetConversationMessages, GetCustomerChat, ListConversations, SendChatMessage, StartConversation,
} from '../application/use-cases/chat-use-cases';
import { customerOf, type CustomerChatRequest } from './customer-auth.middleware';
import { conversationsQuery, idParam, messagesQuery, sendMessageSchema, startConversationSchema } from './chat.schemas';

/** Página pública: el cliente abre su conversación, la lee y escribe. */
export class CustomerChatController {
    constructor(private readonly uc: { start: StartConversation; get: GetCustomerChat; send: SendChatMessage }) {}

    start = async (req: CustomerChatRequest, res: Response) => {
        const body = parseOrThrow(startConversationSchema, req.body ?? {});
        res.status(201).json({ status: 'success', data: await this.uc.start.execute(body) });
    };

    me = async (req: CustomerChatRequest, res: Response) => {
        const { conversationId } = customerOf(req);
        const { before } = parseOrThrow(messagesQuery, req.query);
        res.json({ status: 'success', data: await this.uc.get.execute({ conversationId, before }) });
    };

    send = async (req: CustomerChatRequest, res: Response) => {
        const { conversationId } = customerOf(req);
        const { body, clientId } = parseOrThrow(sendMessageSchema, req.body ?? {});
        const message = await this.uc.send.execute({ author: { kind: 'customer', conversationId }, conversationId, body, clientId });
        res.status(201).json({ status: 'success', data: toCustomerMessageView(message) });
    };
}

/** Bandeja del personal. */
export class StaffChatController {
    constructor(private readonly uc: { list: ListConversations; messages: GetConversationMessages; send: SendChatMessage }) {}

    list = async (req: AuthenticatedRequest, res: Response) => {
        const { search } = parseOrThrow(conversationsQuery, req.query);
        res.json({ status: 'success', data: await this.uc.list.execute({ ctx: toRequestContext(req), search }) });
    };

    messages = async (req: AuthenticatedRequest, res: Response) => {
        const { id } = parseOrThrow(idParam, req.params);
        const { before } = parseOrThrow(messagesQuery, req.query);
        res.json({ status: 'success', data: await this.uc.messages.execute({ ctx: toRequestContext(req), conversationId: id, before }) });
    };

    send = async (req: AuthenticatedRequest, res: Response) => {
        const ctx = toRequestContext(req);
        const { id } = parseOrThrow(idParam, req.params);
        const { body, clientId } = parseOrThrow(sendMessageSchema, req.body ?? {});
        const data = await this.uc.send.execute({ author: { kind: 'staff', ctx }, conversationId: id, body, clientId });
        res.status(201).json({ status: 'success', data });
    };
}
