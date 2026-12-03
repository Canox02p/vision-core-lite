import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import type { ChatServerMessage } from '../application/chat-protocol';
import { buildChat, ctxOf, flush, join } from './support';

const setup = async () => {
    const h = buildChat();
    const ana = await h.start.execute({ name: 'Ana López', phone: '5512345678' });
    const beto = await h.start.execute({ name: 'Beto Ruiz', phone: '5598765432' });
    return { ...h, ana, beto };
};

const types = (msgs: ChatServerMessage[]) => msgs.map(m => m.type);

describe('ChatHub · autenticación', () => {
    it('acepta personal activo o cliente con token válido; rechaza el resto', async () => {
        const h = await setup();
        assert.equal((await h.hub.authenticate('staff:laura')).ok, true);
        assert.equal((await h.hub.authenticate('staff:baja')).ok, false, 'cuenta inactiva');
        assert.equal((await h.hub.authenticate(h.ana.token)).ok, true);
        assert.equal((await h.hub.authenticate('basura')).ok, false);
    });

    it('un mensaje de una conexión no autenticada la cierra con 4401', async () => {
        const h = await setup();
        await h.hub.handle('fantasma', { type: 'ping' });
        assert.deepEqual(h.transport.closed, [{ id: 'fantasma', code: 4401 }]);
    });
});

describe('ChatHub · conectado / en línea', () => {
    it('el cliente sabe si hay alguien de la clínica; se entera cuando entra y cuando se va', async () => {
        const h = await setup();
        await join(h.hub, 'cli', h.ana.token);
        const [welcome] = h.transport.to('cli', 'welcome');
        assert.ok(welcome?.type === 'welcome' && welcome.role === 'customer' && welcome.agentsOnline === false);

        await join(h.hub, 'st1', 'staff:laura');
        await join(h.hub, 'st2', 'staff:carla');
        assert.deepEqual(h.transport.to('cli', 'chat.agents'), [{ type: 'chat.agents', online: true }], 'solo avisa la primera');

        h.hub.disconnect('st1');
        assert.equal(h.transport.to('cli', 'chat.agents').length, 1, 'aún queda alguien');
        h.hub.disconnect('st2');
        assert.deepEqual(h.transport.to('cli', 'chat.agents').at(-1), { type: 'chat.agents', online: false });
    });

    it('el personal ve qué clientes están conectados y su "última vez"', async () => {
        const h = await setup();
        await join(h.hub, 'cli', h.ana.token);
        await join(h.hub, 'st', 'staff:laura');
        const [welcome] = h.transport.to('st', 'welcome');
        assert.ok(welcome?.type === 'welcome' && welcome.role === 'staff' && welcome.onlineConversationIds.includes(h.ana.conversation.id));

        h.clock.tick(60_000);
        h.hub.disconnect('cli');
        await flush();
        const [presence] = h.transport.to('st', 'chat.presence');
        assert.ok(presence?.type === 'chat.presence' && presence.online === false && presence.lastSeenAt === h.clock.now().toISOString());
    });

    it('dos pestañas del mismo cliente: sigue "en línea" hasta que cierra la última', async () => {
        const h = await setup();
        await join(h.hub, 'st', 'staff:laura');
        await join(h.hub, 'cli-a', h.ana.token);
        await join(h.hub, 'cli-b', h.ana.token);
        assert.equal(h.transport.to('st', 'chat.presence').length, 1);
        h.hub.disconnect('cli-a');
        await flush();
        assert.equal(h.transport.to('st', 'chat.presence').length, 1);
        h.hub.disconnect('cli-b');
        await flush();
        assert.equal(h.transport.to('st', 'chat.presence').length, 2);
    });
});

describe('ChatHub · reparto de mensajes', () => {
    it('cada cliente recibe SOLO lo de su conversación; el personal recibe todo', async () => {
        const h = await setup();
        await join(h.hub, 'ana', h.ana.token);
        await join(h.hub, 'beto', h.beto.token);
        await join(h.hub, 'st', 'staff:laura');
        h.transport.clear();

        const sent = await h.send.execute({ author: { kind: 'staff', ctx: ctxOf('laura') }, conversationId: h.ana.conversation.id, body: 'Hola Ana' });
        const conversation = (await h.readModel.getConversation(h.ana.conversation.id))!;
        h.hub.deliverMessage({ message: sent, conversation });

        const [toAna] = h.transport.to('ana', 'chat.message');
        assert.ok(toAna?.type === 'chat.message' && toAna.message.body === 'Hola Ana');
        assert.ok(toAna?.type === 'chat.message' && !('conversation' in toAna), 'el cliente no recibe la ficha de la conversación');
        assert.ok(toAna?.type === 'chat.message' && 'authorName' in toAna.message && toAna.message.authorName === 'Laura');
        assert.deepEqual(h.transport.to('beto'), [], 'Beto no ve nada de Ana');
        assert.deepEqual(types(h.transport.to('st')), ['chat.message']);
    });

    it('las palomitas llegan a ambos lados; el personal además recibe los no leídos', async () => {
        const h = await setup();
        await join(h.hub, 'ana', h.ana.token);
        await join(h.hub, 'st', 'staff:laura');
        h.transport.clear();
        const conversation = (await h.readModel.getConversation(h.ana.conversation.id))!;
        h.hub.deliverReceipts(conversation);
        assert.ok(h.transport.to('st', 'chat.receipts')[0]?.type === 'chat.receipts');
        const [toAna] = h.transport.to('ana', 'chat.receipts');
        assert.ok(toAna?.type === 'chat.receipts' && toAna.unread === undefined);
    });
});

describe('ChatHub · entregado por ack del destinatario', () => {
    it('el mensaje del personal queda "entregado" cuando el socket del cliente lo confirma (una sola vez)', async () => {
        const h = await setup();
        await join(h.hub, 'ana-1', h.ana.token);
        await join(h.hub, 'ana-2', h.ana.token);
        await join(h.hub, 'st', 'staff:laura');
        const sent = await h.send.execute({ author: { kind: 'staff', ctx: ctxOf('laura') }, conversationId: h.ana.conversation.id, body: 'Hola' });
        h.bus.published.length = 0;
        h.hub.deliverMessage({ message: sent, conversation: (await h.readModel.getConversation(h.ana.conversation.id))! });
        assert.equal((await h.repo.findConversation(h.ana.conversation.id))?.receipts.customerDeliveredAt, null, 'sin ack aún no está entregado');

        h.transport.ackFrom('ana-1');
        h.transport.ackFrom('ana-2');
        h.transport.ackFrom('st'); // el eco al personal no cuenta como entrega al cliente
        await flush();
        assert.equal((await h.repo.findConversation(h.ana.conversation.id))?.receipts.customerDeliveredAt?.toISOString(), sent.createdAt);
        assert.equal(h.bus.published.length, 1, 'un solo cambio de palomitas');
    });

    it('el mensaje del cliente queda "entregado" cuando lo confirma cualquier socket del personal', async () => {
        const h = await setup();
        await join(h.hub, 'ana', h.ana.token);
        await join(h.hub, 'st', 'staff:laura');
        const sent = await h.send.execute({ author: { kind: 'customer', conversationId: h.ana.conversation.id }, conversationId: h.ana.conversation.id, body: '¿Precio?' });
        h.hub.deliverMessage({ message: sent, conversation: (await h.readModel.getConversation(h.ana.conversation.id))! });
        h.transport.ackFrom('ana'); // su propio eco no cuenta
        await flush();
        assert.equal((await h.repo.findConversation(h.ana.conversation.id))?.receipts.staffDeliveredAt, null);
        h.transport.ackFrom('st');
        await flush();
        assert.equal((await h.repo.findConversation(h.ana.conversation.id))?.receipts.staffDeliveredAt?.toISOString(), sent.createdAt);
    });
});

describe('ChatHub · escribiendo…', () => {
    it('cliente → solo personal; personal → cliente (nombre de pila) y al resto del personal', async () => {
        const h = await setup();
        await join(h.hub, 'ana', h.ana.token);
        await join(h.hub, 'beto', h.beto.token);
        await join(h.hub, 'laura', 'staff:laura');
        await join(h.hub, 'carla', 'staff:carla');
        h.transport.clear();

        await h.hub.handle('ana', { type: 'chat.typing', typing: true });
        assert.equal(h.transport.to('laura', 'chat.typing').length, 1);
        assert.equal(h.transport.to('beto').length, 0);
        assert.equal(h.transport.to('ana').length, 0, 'no se lo devuelve a sí misma');

        h.transport.clear();
        await h.hub.handle('laura', { type: 'chat.typing', conversationId: h.ana.conversation.id, typing: true });
        const [toAna] = h.transport.to('ana', 'chat.typing');
        assert.ok(toAna?.type === 'chat.typing' && toAna.name === 'Laura' && toAna.userId === undefined);
        const [toCarla] = h.transport.to('carla', 'chat.typing');
        assert.ok(toCarla?.type === 'chat.typing' && toCarla.userId === 'laura');
        assert.equal(h.transport.to('laura').length, 0);
        assert.equal(h.transport.to('beto').length, 0);
    });

    it('un cliente no puede "escribir" en otra conversación (se usa siempre la suya)', async () => {
        const h = await setup();
        await join(h.hub, 'ana', h.ana.token);
        await join(h.hub, 'beto', h.beto.token);
        await join(h.hub, 'st', 'staff:laura');
        h.transport.clear();
        await h.hub.handle('ana', { type: 'chat.typing', conversationId: h.beto.conversation.id, typing: true });
        const [ev] = h.transport.to('st', 'chat.typing');
        assert.ok(ev?.type === 'chat.typing' && ev.conversationId === h.ana.conversation.id);
    });

    it('al desconectarse se apaga su "escribiendo"', async () => {
        const h = await setup();
        await join(h.hub, 'ana', h.ana.token);
        await join(h.hub, 'st', 'staff:laura');
        await h.hub.handle('ana', { type: 'chat.typing', typing: true });
        h.transport.clear();
        h.hub.disconnect('ana');
        const [ev] = h.transport.to('st', 'chat.typing');
        assert.ok(ev?.type === 'chat.typing' && ev.typing === false);
    });
});

describe('ChatHub · palomitas por socket', () => {
    it('el cliente marca leído su conversación; el personal sin conversación marca todo como entregado', async () => {
        const h = await setup();
        await h.send.execute({ author: { kind: 'customer', conversationId: h.ana.conversation.id }, conversationId: h.ana.conversation.id, body: 'hola' });
        await h.send.execute({ author: { kind: 'customer', conversationId: h.beto.conversation.id }, conversationId: h.beto.conversation.id, body: 'hey' });
        await h.send.execute({ author: { kind: 'staff', ctx: ctxOf('laura') }, conversationId: h.ana.conversation.id, body: 'hola Ana' });
        h.clock.tick(1000);
        await join(h.hub, 'ana', h.ana.token);
        await join(h.hub, 'st', 'staff:laura');

        await h.hub.handle('ana', { type: 'chat.mark', state: 'read' });
        assert.ok((await h.repo.findConversation(h.ana.conversation.id))?.receipts.customerReadAt);

        await h.hub.handle('st', { type: 'chat.mark', state: 'delivered' });
        assert.equal((await h.repo.pendingStaffDelivery(10)).length, 0);

        await h.hub.handle('st', { type: 'chat.mark', state: 'read' });
        assert.ok(h.transport.to('st', 'error').some(m => m.type === 'error' && m.code === 'BAD_MESSAGE'));
    });

    it('marcar una conversación inexistente responde un error, no tira la conexión', async () => {
        const h = await setup();
        await join(h.hub, 'st', 'staff:laura');
        await h.hub.handle('st', { type: 'chat.mark', conversationId: '00000000-0000-4000-8000-999999999999', state: 'read' });
        assert.ok(h.transport.to('st', 'error').some(m => m.type === 'error' && m.code === 'CHAT_CONVERSATION_NOT_FOUND'));
    });
});
