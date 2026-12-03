import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { ForbiddenError, NotFoundError } from '../../../shared/domain/errors';
import { JwtTokenService } from '../../auth/infrastructure/jwt-token-service';
import { firstName, toCustomerMessageView } from '../application/chat.dto';
import { ChatEventNames, type ChatMessageSentEvent } from '../application/chat-events';
import { JwtCustomerTokenService } from '../infrastructure/jwt-customer-token.service';
import { buildChat, ctxOf, uuid } from './support';

const startAna = async (h: ReturnType<typeof buildChat>) =>
    h.start.execute({ name: 'Ana López', phone: '5512345678' });

describe('StartConversation', () => {
    it('crea la conversación y entrega un token que solo abre ESA conversación', async () => {
        const h = buildChat();
        const { token, conversation } = await startAna(h);
        assert.equal(conversation.customerName, 'Ana López');
        assert.deepEqual(h.tokens.verify(token)?.conversationId, conversation.id);
    });
});

describe('Tokens: cliente y personal no se mezclan', () => {
    it('el token del cliente no sirve como sesión del personal ni al revés', () => {
        const secret = 'misma-llave-de-la-instalacion-123';
        const staff = new JwtTokenService(secret);
        const customer = new JwtCustomerTokenService(secret);
        const customerToken = customer.issue(uuid(1)).token;
        const staffToken = staff.issue({ userId: 'laura', email: 'l@x.test', role: 'ADMIN' }).token;
        assert.equal(staff.verify(customerToken), null);
        assert.equal(customer.verify(staffToken), null);
        assert.equal(customer.verify(customerToken)?.conversationId, uuid(1));
    });
});

describe('SendChatMessage', () => {
    it('el cliente escribe en su conversación y se publica el evento con la conversación actualizada', async () => {
        const h = buildChat();
        const { conversation } = await startAna(h);
        const sent = await h.send.execute({ author: { kind: 'customer', conversationId: conversation.id }, conversationId: conversation.id, body: '¿Precio de lentes?' });
        assert.equal(sent.sender, 'CUSTOMER');
        assert.equal(sent.author, null);
        const [event] = h.bus.published as ChatMessageSentEvent[];
        assert.equal(event?.name, ChatEventNames.MessageSent);
        assert.equal(event?.payload.conversation.unread, 1);
        assert.equal(event?.payload.conversation.lastMessage?.preview, '¿Precio de lentes?');
    });

    it('un cliente no puede escribir en la conversación de otro', async () => {
        const h = buildChat();
        const a = await startAna(h);
        const b = await h.start.execute({ name: 'Beto', phone: '5598765432' });
        await assert.rejects(
            h.send.execute({ author: { kind: 'customer', conversationId: a.conversation.id }, conversationId: b.conversation.id, body: 'hola' }),
            ForbiddenError,
        );
    });

    it('el personal responde con su nombre; una cuenta inactiva no puede', async () => {
        const h = buildChat();
        const { conversation } = await startAna(h);
        const sent = await h.send.execute({ author: { kind: 'staff', ctx: ctxOf('ivan') }, conversationId: conversation.id, body: 'Desde $850' });
        assert.deepEqual(sent.author, { userId: 'ivan', name: 'Dr. Iván Pérez' });
        assert.equal(toCustomerMessageView(sent).authorName, 'Dr. Iván', 'el cliente solo ve el nombre de pila');
        assert.equal('author' in toCustomerMessageView(sent), false, 'ni el id interno del usuario');
        await assert.rejects(
            h.send.execute({ author: { kind: 'staff', ctx: ctxOf('baja') }, conversationId: conversation.id, body: 'x' }),
            ForbiddenError,
        );
    });

    it('un reintento con el mismo clientId no duplica el mensaje ni el evento', async () => {
        const h = buildChat();
        const { conversation } = await startAna(h);
        const input = { author: { kind: 'customer' as const, conversationId: conversation.id }, conversationId: conversation.id, body: 'hola', clientId: 'tmp-1' };
        const first = await h.send.execute(input);
        const again = await h.send.execute(input);
        assert.equal(again.id, first.id);
        assert.equal(h.repo.messages.length, 1);
        assert.equal(h.bus.published.length, 1);
    });

    it('conversación inexistente → 404', async () => {
        const h = buildChat();
        await assert.rejects(
            h.send.execute({ author: { kind: 'staff', ctx: ctxOf('laura') }, conversationId: uuid(999), body: 'x' }),
            NotFoundError,
        );
    });
});

describe('AcknowledgeChat', () => {
    it('solo publica cuando una palomita cambia, y "leído" deja en 0 los no leídos', async () => {
        const h = buildChat();
        const { conversation } = await startAna(h);
        await h.send.execute({ author: { kind: 'customer', conversationId: conversation.id }, conversationId: conversation.id, body: 'hola' });
        h.bus.published.length = 0;
        h.clock.tick(1000);
        assert.equal(await h.acknowledge.execute({ reader: 'staff', conversationId: conversation.id, state: 'read' }), true);
        assert.equal(await h.acknowledge.execute({ reader: 'staff', conversationId: conversation.id, state: 'read' }), false);
        assert.deepEqual(h.bus.names(), [ChatEventNames.ReceiptsUpdated]);
        assert.equal((await h.readModel.getConversation(conversation.id))?.unread, 0);
    });
});

describe('firstName', () => {
    it('toma el nombre de pila y respeta títulos', () => {
        assert.equal(firstName('Laura Admin (demo)'), 'Laura');
        assert.equal(firstName('Dr. Iván Optometrista'), 'Dr. Iván');
        assert.equal(firstName('Carla'), 'Carla');
    });
});
