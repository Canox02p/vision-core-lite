import { after, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import type { Server } from 'socket.io';
import { createSocketServer } from '../../../shared/infrastructure/socketio-gateway';
import { testSocket } from '../../../shared/__tests__/support/socket-test-client';
import { RealtimeHub } from '../application/realtime-hub';
import { RealtimeGateway } from '../infrastructure/realtime-gateway';
import type { ServerMessage } from '../domain/protocol';
import { APPT, APPT_CANCELLED, appointments, rooms, users, verifier } from './support';

type Msg<T extends ServerMessage['type']> = Extract<ServerMessage, { type: T }>;
const quiet = { info: () => {}, warn: () => {} };

describe('RealtimeGateway (Socket.IO real sobre HTTP)', () => {
    let io: Server;
    let detach: () => Promise<void>;
    let base: string;

    before(async () => {
        const http = createServer();
        io = createSocketServer(http, ['https://app.visioncore.test'], quiet);
        const gateway = new RealtimeGateway({ maxMessagesPer10s: 15, logger: quiet });
        let n = 0;
        const hub = new RealtimeHub({ transport: gateway, verifier, users, rooms, appointments, clock: { now: () => new Date() }, ids: { next: () => `m${++n}` } });
        gateway.bindHub(hub);
        detach = gateway.attach(io);
        await new Promise<void>(r => http.listen(0, '127.0.0.1', () => r()));
        base = `http://127.0.0.1:${(http.address() as AddressInfo).port}`;
    });

    after(async () => {
        await detach();
        await io.close();
    });

    it('rechaza el handshake desde un origen no permitido (403)', async () => {
        const res = await fetch(`${base}/socket.io/?EIO=4&transport=polling`, { headers: { Origin: 'https://sitio-malicioso.test' } });
        assert.equal(res.status, 403);
        const ok = await fetch(`${base}/socket.io/?EIO=4&transport=polling`, { headers: { Origin: 'https://app.visioncore.test' } });
        assert.equal(ok.status, 200);
    });

    it('sin token, con token inválido o de una cuenta inactiva: connect_error SESSION_INVALID', async () => {
        for (const token of [null, 'token:nadie', 'token:off']) {
            const c = testSocket(`${base}/realtime`, { token });
            const err = await c.rejected();
            assert.equal(err.data?.code, 'SESSION_INVALID', `token ${token}`);
            c.socket.close();
        }
    });

    it('flujo bidireccional: welcome, ping → pong, mensajes inválidos → error BAD_MESSAGE', async () => {
        const c = testSocket(`${base}/realtime`, { token: 'token:recep', origin: 'https://app.visioncore.test' });
        const welcome = await c.next<Msg<'welcome'>>('welcome');
        assert.equal(welcome.user.role, 'RECEPTIONIST');
        c.socket.emit('ping', { id: 'x1', sentAt: 42 });
        const pong = await c.next<Msg<'pong'>>('pong');
        assert.equal(pong.id, 'x1');
        c.socket.emit('subscribe', { channels: ['canal-inventado'] });
        await c.next<Msg<'error'>>('error', e => e.code === 'BAD_MESSAGE');
        c.socket.emit('ping', 'esto no es un objeto');
        assert.equal(c.inbox.filter(m => m.event === 'error').length >= 1, true);
        c.socket.close();
    });

    it('intercomunicador con ack nativo de Socket.IO: lo que envía uno lo recibe el otro', async () => {
        const r = testSocket(`${base}/realtime`, { token: 'token:recep' });
        const o = testSocket(`${base}/realtime`, { token: 'token:opto' });
        await Promise.all([r.next('welcome'), o.next('welcome')]);
        r.socket.emit('subscribe', { channels: ['intercom', 'presence'] });
        o.socket.emit('subscribe', { channels: ['intercom'] });
        await Promise.all([r.next('subscribed'), o.next('subscribed')]);

        const ack = await r.socket.timeout(2_000).emitWithAck('intercom.arrival', { appointmentId: APPT }) as { ok: boolean; data?: { delivered: number } };
        assert.equal(ack.ok, true);
        const got = await o.next<Msg<'intercom'>>('intercom');
        assert.equal(got.kind, 'arrival');
        assert.equal(got.from.name, 'Carla Recepción');

        const denied = await r.socket.timeout(2_000).emitWithAck('intercom.call', { appointmentId: APPT }) as { ok: boolean; error?: { code: string } };
        assert.equal(denied.ok, false, 'recepción no puede pedir "que pase"');
        const cancelled = await o.socket.timeout(2_000).emitWithAck('intercom.call', { appointmentId: APPT_CANCELLED }) as { ok: boolean; error?: { code: string } };
        assert.equal(cancelled.error?.code, 'APPOINTMENT_NOT_ACTIVE');

        o.socket.close();
        const presence = await r.next<Msg<'presence'>>('presence', p => p.users.length === 1);
        assert.equal(presence.users[0]!.userId, 'recep');
        r.socket.close();
    });

    it('desconecta a quien excede el límite de mensajes', async () => {
        const c = testSocket(`${base}/realtime`, { token: 'token:recep' });
        await c.next('welcome');
        const gone = c.disconnected();
        for (let i = 0; i < 20; i++) c.socket.emit('ping', {});
        assert.equal(await gone, 'io server disconnect');
        assert.ok(c.inbox.some(m => m.event === 'error' && (m.payload as Msg<'error'>).code === 'TOO_MANY_MESSAGES'));
    });
});
