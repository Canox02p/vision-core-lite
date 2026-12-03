import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { APPT, APPT_CANCELLED, FakeTransport, buildHub, join } from './support';

describe('RealtimeHub · autenticación', () => {
    it('acepta un token válido de cuenta activa y rechaza el resto', async () => {
        const hub = buildHub();
        assert.equal((await hub.authenticate('token:recep')).ok, true);
        assert.equal((await hub.authenticate('token:off')).ok, false, 'cuenta desactivada');
        assert.equal((await hub.authenticate('token:nadie')).ok, false);
        assert.equal((await hub.authenticate('basura')).ok, false);
    });

    it('al conectar envía welcome con el usuario y el protocolo', async () => {
        const t = new FakeTransport();
        const hub = buildHub(t);
        await join(hub, 'c1', 'recep');
        const [welcome] = t.to('c1', 'welcome');
        assert.equal(welcome?.type === 'welcome' && welcome.user.name, 'Carla Recepción');
        assert.equal(welcome?.type === 'welcome' && welcome.protocol, 1);
    });

    it('un mensaje de una conexión no autenticada la cierra con 4401', async () => {
        const t = new FakeTransport();
        const hub = buildHub(t);
        await hub.handle('fantasma', { type: 'ping' });
        assert.deepEqual(t.closed, [{ id: 'fantasma', code: 4401 }]);
    });
});

describe('RealtimeHub · canales', () => {
    it('recepción no puede suscribirse a consultas (datos clínicos)', async () => {
        const t = new FakeTransport();
        const hub = buildHub(t);
        await join(hub, 'c1', 'recep');
        await hub.handle('c1', { type: 'subscribe', channels: ['agenda', 'consultations'] });
        const [sub] = t.to('c1', 'subscribed');
        assert.deepEqual(sub?.type === 'subscribed' && sub.channels, ['agenda']);
        assert.equal(t.to('c1', 'error')[0]?.type === 'error' && t.to('c1', 'error')[0]?.type, 'error');
    });

    it('publish llega solo a suscriptores del canal y de la MISMA sala', async () => {
        const t = new FakeTransport();
        const hub = buildHub(t);
        await join(hub, 'a1', 'recep');
        await join(hub, 'a2', 'opto');
        await join(hub, 'b1', 'other'); // otra sala
        await hub.handle('a1', { type: 'subscribe', channels: ['agenda'] });
        await hub.handle('b1', { type: 'subscribe', channels: ['agenda'] });
        t.clear();
        const delivered = hub.publish('clinic-a', 'agenda', { type: 'event', channel: 'agenda', event: { name: 'x', occurredAt: '', actor: null, data: {} } });
        assert.equal(delivered, 1);
        assert.deepEqual(t.sent.map(s => s.to), ['a1']);
    });

    it('unsubscribe deja de recibir', async () => {
        const t = new FakeTransport();
        const hub = buildHub(t);
        await join(hub, 'a1', 'recep');
        await hub.handle('a1', { type: 'subscribe', channels: ['agenda', 'patients'] });
        await hub.handle('a1', { type: 'unsubscribe', channels: ['agenda'] });
        assert.equal(hub.publish('clinic-a', 'agenda', { type: 'error', code: 'x', message: 'x' }), 0);
        assert.equal(hub.publish('clinic-a', 'patients', { type: 'error', code: 'x', message: 'x' }), 1);
    });

    it('ping responde pong con el mismo id y la hora de envío (para medir latencia)', async () => {
        const t = new FakeTransport();
        const hub = buildHub(t);
        await join(hub, 'a1', 'recep');
        await hub.handle('a1', { type: 'ping', id: 'p-7', sentAt: 123 });
        const [pong] = t.to('a1', 'pong');
        assert.equal(pong?.type === 'pong' && pong.id, 'p-7');
        assert.equal(pong?.type === 'pong' && pong.sentAt, 123);
    });
});

describe('RealtimeHub · presencia', () => {
    it('agrupa pestañas por usuario, refleja vista/edición y quita al salir', async () => {
        const t = new FakeTransport();
        const hub = buildHub(t);
        await join(hub, 'a1', 'recep');
        await hub.handle('a1', { type: 'subscribe', channels: ['presence'] });
        await join(hub, 'a2', 'opto');
        await join(hub, 'a3', 'opto'); // segunda pestaña del mismo usuario
        await hub.handle('a2', { type: 'presence.update', view: 'agenda', editingAppointmentId: APPT });

        const last = t.to('a1', 'presence').at(-1);
        assert.ok(last?.type === 'presence');
        const opto = last.users.find(u => u.userId === 'opto')!;
        assert.equal(opto.connections, 2);
        assert.deepEqual(opto.views, ['agenda']);
        assert.deepEqual(opto.editingAppointmentIds, [APPT]);

        hub.disconnect('a2');
        hub.disconnect('a3');
        const after = t.to('a1', 'presence').at(-1);
        assert.ok(after?.type === 'presence');
        assert.deepEqual(after.users.map(u => u.userId), ['recep']);
    });

    it('no difunde si la presencia no cambió', async () => {
        const t = new FakeTransport();
        const hub = buildHub(t);
        await join(hub, 'a1', 'recep');
        await hub.handle('a1', { type: 'subscribe', channels: ['presence'] });
        await hub.handle('a1', { type: 'presence.update', view: 'agenda', editingAppointmentId: null });
        const count = t.to('a1', 'presence').length;
        await hub.handle('a1', { type: 'presence.update', view: 'agenda', editingAppointmentId: null });
        assert.equal(t.to('a1', 'presence').length, count);
    });
});

describe('RealtimeHub · intercomunicador (bidireccional con ack)', () => {
    it('recepción avisa llegada → consultorio la recibe → consultorio llama → recepción la recibe', async () => {
        const t = new FakeTransport();
        const hub = buildHub(t);
        await join(hub, 'r', 'recep');
        await join(hub, 'o', 'opto');
        await hub.handle('r', { type: 'subscribe', channels: ['intercom'] });
        await hub.handle('o', { type: 'subscribe', channels: ['intercom'] });

        await hub.handle('r', { type: 'intercom.arrival', id: 'req-1', appointmentId: APPT });
        const arrival = t.to('o', 'intercom')[0];
        assert.ok(arrival?.type === 'intercom');
        assert.equal(arrival.kind, 'arrival');
        assert.equal(arrival.appointment.patient.name, 'Mariana Solís');
        assert.equal(arrival.from.name, 'Carla Recepción');
        assert.deepEqual(t.to('r', 'ack')[0], { type: 'ack', id: 'req-1', ok: true, data: { delivered: 2 } });

        await hub.handle('o', { type: 'intercom.call', id: 'req-2', appointmentId: APPT });
        const call = t.to('r', 'intercom').find(m => m.type === 'intercom' && m.kind === 'call');
        assert.ok(call?.type === 'intercom' && call.from.name === 'Dr. Iván');
    });

    it('recepción no puede "llamar" pacientes; citas inexistentes o canceladas no se anuncian', async () => {
        const t = new FakeTransport();
        const hub = buildHub(t);
        await join(hub, 'r', 'recep');
        await hub.handle('r', { type: 'intercom.call', id: 'a', appointmentId: APPT });
        await hub.handle('r', { type: 'intercom.arrival', id: 'b', appointmentId: '33333333-3333-4333-8333-333333333333' });
        await hub.handle('r', { type: 'intercom.arrival', id: 'c', appointmentId: APPT_CANCELLED });
        const codes = t.to('r', 'ack').map(a => (a.type === 'ack' && !a.ok ? a.error.code : 'ok'));
        assert.deepEqual(codes, ['FORBIDDEN', 'APPOINTMENT_NOT_FOUND', 'APPOINTMENT_NOT_ACTIVE']);
    });
});
