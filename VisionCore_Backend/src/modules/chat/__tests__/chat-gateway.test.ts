import { after, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import type { Server } from 'socket.io';
import { SocketIoGateway, createSocketServer } from '../../../shared/infrastructure/socketio-gateway';
import { testSocket } from '../../../shared/__tests__/support/socket-test-client';
import { ChatHub, type ChatPrincipal } from '../application/chat-hub';
import type { ChatClientMessage, ChatServerMessage } from '../application/chat-protocol';
import { AcknowledgeAllDeliveredToStaff, RecordCustomerSeen } from '../application/use-cases/chat-use-cases';
import type { ChatMessageSentEvent } from '../application/chat-events';
import { chatClientMessageSchema } from '../infrastructure/chat-message.schema';
import { buildChat, ctxOf, staffDirectory, staffSessions } from './support';

type Msg<T extends ChatServerMessage['type']> = Extract<ChatServerMessage, { type: T }>;
const quiet = { info: () => {}, warn: () => {} };

/** Espera a que se cumpla una condición asíncrona (las palomitas se guardan tras el ack). */
const eventually = async (check: () => Promise<boolean>, ms = 2_000) => {
    const end = Date.now() + ms;
    while (Date.now() < end) {
        if (await check()) return;
        await new Promise(r => setTimeout(r, 20));
    }
    throw new Error('la condición no se cumplió a tiempo');
};

describe('Chat sobre Socket.IO real (namespace /chat)', () => {
    let io: Server;
    let detach: () => Promise<void>;
    let url: string;
    let h: ReturnType<typeof buildChat>;
    let hub: ChatHub;
    let ana: Awaited<ReturnType<typeof h.start.execute>>;

    before(async () => {
        h = buildChat();
        ana = await h.start.execute({ name: 'Ana López', phone: '5512345678' });
        const http = createServer();
        io = createSocketServer(http, [], quiet);
        const gateway = new SocketIoGateway<ChatClientMessage, ChatPrincipal, ChatServerMessage>({ namespace: '/chat', schema: chatClientMessageSchema, logger: quiet });
        hub = new ChatHub({
            transport: gateway, staffSessions, staff: staffDirectory, customerTokens: h.tokens, chats: h.repo, clock: h.clock,
            acknowledge: h.acknowledge,
            acknowledgeAll: new AcknowledgeAllDeliveredToStaff({ chats: h.repo, acknowledge: h.acknowledge }),
            recordSeen: new RecordCustomerSeen({ chats: h.repo, clock: h.clock }),
            logger: quiet,
        });
        gateway.bindHub(hub);
        detach = gateway.attach(io);
        await new Promise<void>(r => http.listen(0, '127.0.0.1', () => r()));
        url = `http://127.0.0.1:${(http.address() as AddressInfo).port}/chat`;
    });

    after(async () => {
        await detach();
        await io.close();
    });

    /** Envía por el caso de uso (como haría REST) y reparte como lo haría el bus. */
    const sendAndDeliver = async (input: Parameters<typeof h.send.execute>[0]) => {
        h.bus.published.length = 0;
        const sent = await h.send.execute(input);
        hub.deliverMessage((h.bus.published[0] as ChatMessageSentEvent).payload);
        return sent;
    };

    it('un token que no es del chat no conecta', async () => {
        const c = testSocket(url, { token: 'staff:baja' });
        assert.equal((await c.rejected()).data?.code, 'SESSION_INVALID');
        c.socket.close();
    });

    it('mensaje del personal → el cliente lo recibe y su ack lo deja "entregado"; el cliente ve "en línea"', async () => {
        const customer = testSocket(url, { token: ana.token });
        const welcome = await customer.next<Msg<'welcome'>>('welcome');
        assert.ok(welcome.role === 'customer' && welcome.agentsOnline === false);

        const staff = testSocket(url, { token: 'staff:laura' });
        await staff.next('welcome');
        assert.equal((await customer.next<Msg<'chat.agents'>>('chat.agents')).online, true);

        const sent = await sendAndDeliver({ author: { kind: 'staff', ctx: ctxOf('laura') }, conversationId: ana.conversation.id, body: 'Hola Ana' });
        const got = await customer.next<Msg<'chat.message'>>('chat.message');
        assert.equal(got.message.body, 'Hola Ana');
        await eventually(async () => (await h.repo.findConversation(ana.conversation.id))?.receipts.customerDeliveredAt?.toISOString() === sent.createdAt);

        customer.socket.close();
        staff.socket.close();
    });

    it('si el cliente no confirma (sin ack), el mensaje NO queda entregado', async () => {
        const customer = testSocket(url, { token: ana.token, onAck: { 'chat.message': false } });
        await customer.next('welcome');
        const before = (await h.repo.findConversation(ana.conversation.id))?.receipts.customerDeliveredAt?.getTime();
        h.clock.tick(1_000);
        await sendAndDeliver({ author: { kind: 'staff', ctx: ctxOf('carla') }, conversationId: ana.conversation.id, body: 'Otro' });
        await customer.next('chat.message');
        await new Promise(r => setTimeout(r, 150));
        assert.equal((await h.repo.findConversation(ana.conversation.id))?.receipts.customerDeliveredAt?.getTime(), before);
        customer.socket.close();
    });

    it('"escribiendo…" del cliente llega al personal y se apaga al desconectarse', async () => {
        const staff = testSocket(url, { token: 'staff:laura' });
        const customer = testSocket(url, { token: ana.token });
        await Promise.all([staff.next('welcome'), customer.next('welcome')]);
        customer.socket.emit('chat.typing', { typing: true });
        const on = await staff.next<Msg<'chat.typing'>>('chat.typing', t => t.typing);
        assert.equal(on.name, 'Ana López');
        customer.socket.close();
        await staff.next<Msg<'chat.typing'>>('chat.typing', t => !t.typing);
        await staff.next<Msg<'chat.presence'>>('chat.presence', p => !p.online);
        staff.socket.close();
    });
});
