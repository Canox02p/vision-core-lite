import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { InMemoryEventBus } from '../../../shared/infrastructure/in-memory-event-bus';
import { registerDomainEventRelay } from '../application/domain-event-relay';
import { APPT, FakeTransport, appointments, buildHub, join, rooms, users } from './support';

describe('Relevo de eventos de dominio → WebSocket', () => {
    const setup = async () => {
        const t = new FakeTransport();
        const hub = buildHub(t);
        const bus = new InMemoryEventBus();
        registerDomainEventRelay({ bus, hub, rooms, users, appointments });
        await join(hub, 'r', 'recep');
        await join(hub, 'o', 'opto');
        await hub.handle('r', { type: 'subscribe', channels: ['agenda', 'patients', 'consultations'] });
        await hub.handle('o', { type: 'subscribe', channels: ['agenda', 'consultations'] });
        t.clear();
        return { t, bus };
    };

    it('una cita agendada llega al canal agenda con nombre del paciente y de quien la hizo', async () => {
        const { t, bus } = await setup();
        await bus.publishAndWait([{
            name: 'appointment.scheduled', occurredAt: new Date('2026-12-01T15:00:00Z'), actorId: 'recep',
            payload: { appointment: { id: APPT, patientId: 'p1', practitionerId: 'opto', startsAt: 'a', endsAt: 'b', status: 'SCHEDULED' } },
        }]);
        const msg = t.to('o', 'event')[0];
        assert.ok(msg?.type === 'event');
        assert.equal(msg.channel, 'agenda');
        assert.equal(msg.event.name, 'appointment.scheduled');
        assert.equal(msg.event.actor?.name, 'Carla Recepción');
        assert.equal(msg.event.data.patientName, 'Mariana Solís');
    });

    it('una consulta llega completa solo a personal clínico; recepción solo ve "revisiones cambiaron"', async () => {
        const { t, bus } = await setup();
        await bus.publishAndWait([{
            name: 'consultation.recorded', occurredAt: new Date(), actorId: 'opto',
            payload: { consultation: { id: 'c1', patientId: 'p1', patientName: 'Mariana Solís', doctorId: 'opto' } },
        }]);
        assert.deepEqual(t.to('o', 'event').map(m => m.type === 'event' && `${m.channel}:${m.event.name}`), ['consultations:consultation.recorded', 'agenda:followups.changed']);
        assert.deepEqual(t.to('r', 'event').map(m => m.type === 'event' && `${m.channel}:${m.event.name}`), ['agenda:followups.changed']);
    });
});
