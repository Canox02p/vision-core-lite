/*
 * Pruebas de src/shared/infrastructure/in-memory-event-bus.ts. Viven aquí
 * porque este módulo es el primer consumidor del bus; pueden moverse a
 * src/shared/__tests__ sin cambios.
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import type { DomainEvent } from '../domain/domain-event';
import { InMemoryEventBus } from '../infrastructure/in-memory-event-bus';

const event = (name: string): DomainEvent => ({
    name,
    occurredAt: new Date('2026-12-01T15:00:00.000Z'),
    actorId: 'user-1',
    payload: { n: 1 },
});

/** Deja correr los setImmediate y las promesas que encadenan. */
const flush = () => new Promise<void>(resolve => setImmediate(() => setImmediate(resolve)));

class SpyLogger {
    readonly errors: unknown[][] = [];
    error = (...args: unknown[]): void => { this.errors.push(args); };
}

describe('InMemoryEventBus', () => {
    it('publish no espera a los suscriptores (corren después, fuera del flujo principal)', async () => {
        const bus = new InMemoryEventBus(new SpyLogger());
        const received: string[] = [];
        bus.subscribe('appointment.scheduled', async e => { received.push(e.name); });

        await bus.publish([event('appointment.scheduled')]);
        assert.deepEqual(received, [], 'aún no debe haber corrido');

        await flush();
        assert.deepEqual(received, ['appointment.scheduled']);
    });

    it('un handler que falla no rompe a los demás ni al publicador, y se registra', async () => {
        const logger = new SpyLogger();
        const bus = new InMemoryEventBus(logger);
        const received: string[] = [];
        bus.subscribe('appointment.cancelled', async () => { throw new Error('Odoo caído'); });
        bus.subscribe('appointment.cancelled', async e => { received.push(`segundo:${e.name}`); });

        await assert.doesNotReject(bus.publish([event('appointment.cancelled')]));
        await flush();

        assert.deepEqual(received, ['segundo:appointment.cancelled']);
        assert.equal(logger.errors.length, 1);
        assert.match(String(logger.errors[0]?.[0]), /appointment\.cancelled/);
    });

    it('cada handler solo recibe los eventos a los que se suscribió', async () => {
        const bus = new InMemoryEventBus(new SpyLogger());
        const received: string[] = [];
        bus.subscribe('appointment.updated', async e => { received.push(e.name); });

        await bus.publish([event('appointment.scheduled'), event('appointment.updated'), event('otro.evento')]);
        await flush();
        assert.deepEqual(received, ['appointment.updated']);
    });

    it('publish sin suscriptores no falla', async () => {
        const bus = new InMemoryEventBus(new SpyLogger());
        await assert.doesNotReject(bus.publish([event('sin.suscriptores')]));
    });

    it('publishAndWait ejecuta en orden y espera a que terminen', async () => {
        const bus = new InMemoryEventBus(new SpyLogger());
        const received: string[] = [];
        bus.subscribe('a', async () => { await flush(); received.push('a1'); });
        bus.subscribe('a', async () => { received.push('a2'); });

        await bus.publishAndWait([event('a')]);
        assert.deepEqual(received, ['a1', 'a2']);
    });
});
