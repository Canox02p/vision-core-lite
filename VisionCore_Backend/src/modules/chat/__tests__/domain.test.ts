import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { ValidationError } from '../../../shared/domain/errors';
import { ChatMessage, MAX_MESSAGE_LENGTH } from '../domain/chat-message';
import { Conversation } from '../domain/conversation';

const T = (min: number) => new Date(Date.UTC(2026, 11, 1, 16, min));
const conv = () => Conversation.start({ id: 'c1', name: '  Ana   López ', phone: '55 1234 5678' }, T(0));
const msg = (id: string, sender: 'CUSTOMER' | 'STAFF', at: Date, body = 'Hola') =>
    ChatMessage.compose(sender === 'STAFF'
        ? { id, conversationId: 'c1', body, sender, staff: { userId: 'laura', name: 'Laura' } }
        : { id, conversationId: 'c1', body, sender }, at);

describe('Conversation · datos del cliente', () => {
    it('normaliza el nombre y valida teléfono y correo', () => {
        const c = conv();
        assert.equal(c.customer.name, 'Ana López');
        assert.throws(() => Conversation.start({ id: 'x', name: 'A', phone: '5512345678' }, T(0)), ValidationError);
        assert.throws(() => Conversation.start({ id: 'x', name: 'Ana', phone: '123' }, T(0)), ValidationError);
        assert.throws(() => Conversation.start({ id: 'x', name: 'Ana', phone: 'llámame' }, T(0)), ValidationError);
        assert.throws(() => Conversation.start({ id: 'x', name: 'Ana', phone: '5512345678', email: 'no-es-correo' }, T(0)), ValidationError);
        assert.equal(Conversation.start({ id: 'x', name: 'Ana', phone: '+52 (55) 1234-5678', email: ' ANA@Mail.com ' }, T(0)).customer.email, 'ana@mail.com');
    });
});

describe('ChatMessage', () => {
    it('recorta espacios, conserva saltos de línea y rechaza vacíos o demasiado largos', () => {
        assert.equal(msg('m', 'CUSTOMER', T(1), '  hola\r\n¿precio?  ').body, 'hola\n¿precio?');
        assert.throws(() => msg('m', 'CUSTOMER', T(1), '   '), ValidationError);
        assert.throws(() => msg('m', 'CUSTOMER', T(1), 'x'.repeat(MAX_MESSAGE_LENGTH + 1)), ValidationError);
    });

    it('la vista previa es de una línea y se corta', () => {
        assert.equal(msg('m', 'CUSTOMER', T(1), 'a\nb').preview, 'a b');
        assert.ok(msg('m', 'CUSTOMER', T(1), 'x'.repeat(500)).preview.length <= 140);
    });
});

describe('Conversation · resumen', () => {
    it('un mensaje viejo que llega tarde no reemplaza al último', () => {
        const c = conv();
        c.record(msg('m2', 'STAFF', T(5), 'nuevo'));
        c.record(msg('m1', 'CUSTOMER', T(3), 'viejo'));
        assert.equal(c.lastMessagePreview, 'nuevo');
        assert.equal(c.lastMessageSender, 'STAFF');
        assert.deepEqual(c.lastCustomerMessageAt, T(3));
        assert.deepEqual(c.lastStaffMessageAt, T(5));
    });
});

describe('Conversation · palomitas (marcas de agua)', () => {
    it('sin mensajes del otro lado no hay nada que confirmar', () => {
        const c = conv();
        c.record(msg('m1', 'CUSTOMER', T(1)));
        assert.equal(c.acknowledge('customer', 'read', T(9), T(9)), false, 'el cliente no tiene mensajes del personal');
    });

    it('leer implica entregado; la marca nunca pasa del último mensaje real', () => {
        const c = conv();
        c.record(msg('m1', 'CUSTOMER', T(1)));
        assert.equal(c.acknowledge('staff', 'read', T(30), T(30)), true);
        assert.deepEqual(c.receipts.staffReadAt, T(1));
        assert.deepEqual(c.receipts.staffDeliveredAt, T(1));
    });

    it('las marcas solo avanzan (un "entregado" tardío no borra un "leído")', () => {
        const c = conv();
        c.record(msg('m1', 'STAFF', T(1)));
        c.record(msg('m2', 'STAFF', T(2)));
        assert.equal(c.acknowledge('customer', 'read', T(2), T(3)), true);
        assert.equal(c.acknowledge('customer', 'delivered', T(1), T(4)), false);
        assert.deepEqual(c.receipts.customerReadAt, T(2));
        assert.deepEqual(c.receipts.customerDeliveredAt, T(2));
    });

    it('entregado no implica leído y repetir la misma confirmación no cambia nada', () => {
        const c = conv();
        c.record(msg('m1', 'STAFF', T(1)));
        assert.equal(c.acknowledge('customer', 'delivered', T(1), T(2)), true);
        assert.equal(c.receipts.customerReadAt, null);
        assert.equal(c.acknowledge('customer', 'delivered', T(1), T(3)), false);
    });

    it('pendingStaffDelivery refleja si el personal ya recibió lo último del cliente', () => {
        const c = conv();
        assert.equal(c.pendingStaffDelivery, false);
        c.record(msg('m1', 'CUSTOMER', T(1)));
        assert.equal(c.pendingStaffDelivery, true);
        c.acknowledge('staff', 'delivered', T(1), T(2));
        assert.equal(c.pendingStaffDelivery, false);
        c.record(msg('m2', 'CUSTOMER', T(3)));
        assert.equal(c.pendingStaffDelivery, true);
    });
});
