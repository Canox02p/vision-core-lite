import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { Appointment } from '../../../appointments/domain/appointment';
import { TimeSlot } from '../../../appointments/domain/time-slot';
import type { AppointmentEvent } from '../../../appointments/domain/appointment-events';
import { OdooError, type OdooClient } from '../application/ports/odoo-client';
import type { SyncEntityType, SyncLink, SyncLinkRepository } from '../application/ports/sync-link.repository';
import { SyncAppointmentToOdoo } from '../application/sync-appointment-to-odoo';
import { toOdooDatetime } from '../application/odoo-mapping';
import { JsonRpcOdooClient } from '../infrastructure/json-rpc-odoo-client';

const NOW = new Date('2026-12-01T15:00:00.000Z');
const START = new Date('2026-12-02T16:00:00.000Z');

const events = (): { a: Appointment; next: () => AppointmentEvent[] } => {
    const a = Appointment.schedule({ id: 'appt-1', patientId: 'p1', practitionerId: 'u1', slot: TimeSlot.fromDuration(START, 30), reason: 'Examen', createdById: 'u1' }, NOW);
    return { a, next: () => a.pullEvents() };
};

const fakeOdoo = (failWith?: string) => {
    const calls: Array<{ op: string; model: string; values?: Record<string, unknown>; ids?: number[] }> = [];
    let id = 100;
    const client: OdooClient = {
        search: async (model) => { calls.push({ op: 'search', model }); return []; },
        create: async (model, values) => { if (failWith) throw new OdooError(failWith); calls.push({ op: 'create', model, values }); return ++id; },
        write: async (model, ids, values) => { calls.push({ op: 'write', model, ids, values }); },
    };
    return { client, calls };
};

const memLinks = () => {
    const rows = new Map<string, SyncLink>();
    const repo: SyncLinkRepository & { rows: typeof rows } = {
        rows,
        find: async (t: SyncEntityType, id: string) => rows.get(`${t}:${id}`) ?? null,
        save: async l => { rows.set(`${l.entityType}:${l.entityId}`, l); },
    };
    return repo;
};

const build = (failWith?: string) => {
    const odoo = fakeOdoo(failWith);
    const links = memLinks();
    const sync = new SyncAppointmentToOdoo({
        odoo: odoo.client, links, clock: { now: () => NOW }, logger: { error: () => {} },
        source: {
            getPatient: async id => ({ id, name: 'Mariana Solís', phone: '55', email: null }),
            getPractitionerName: async () => 'Dr. Iván',
        },
    });
    return { sync, links, calls: odoo.calls };
};

describe('SyncAppointmentToOdoo', () => {
    it('primera vez: crea contacto y evento; después actualiza el mismo evento', async () => {
        const { sync, links, calls } = build();
        const { a, next } = events();
        await sync.handle(next()[0]!);
        a.confirm(NOW, 'u1');
        await sync.handle(next()[0]!);

        assert.deepEqual(calls.map(c => `${c.op}:${c.model}`), ['search:res.partner', 'create:res.partner', 'create:calendar.event', 'write:calendar.event']);
        const created = calls[2]!.values!;
        assert.equal(created.start, '2026-12-02 16:00:00');
        assert.equal(created.stop, '2026-12-02 16:30:00');
        assert.deepEqual(created.partner_ids, [[6, 0, [101]]]);
        assert.equal(links.rows.get('APPOINTMENT:appt-1')!.externalId, '102');
        assert.equal(links.rows.get('APPOINTMENT:appt-1')!.status, 'SYNCED');
    });

    it('al cancelar archiva el evento (active=false)', async () => {
        const { sync, calls } = build();
        const { a, next } = events();
        await sync.handle(next()[0]!);
        a.cancel('El paciente avisó', NOW, 'u1');
        await sync.handle(next()[0]!);
        assert.deepEqual(calls.at(-1), { op: 'write', model: 'calendar.event', ids: [102], values: { active: false } });
    });

    it('cancelar una cita que nunca llegó a Odoo no hace nada', async () => {
        const { sync, calls } = build();
        const { a, next } = events();
        next();
        a.cancel('Error de captura', NOW, 'u1');
        await sync.handle(next()[0]!);
        assert.equal(calls.length, 0);
    });

    it('si Odoo falla no lanza: deja el vínculo en FAILED con el error', async () => {
        const { sync, links } = build('Odoo caído');
        const { next } = events();
        await sync.handle(next()[0]!);
        const link = links.rows.get('APPOINTMENT:appt-1')!;
        assert.equal(link.status, 'FAILED');
        assert.equal(link.lastError, 'Odoo caído');
        assert.equal(link.attempts, 1);
    });

    it('serializa eventos seguidos de la misma cita: un solo evento creado en Odoo', async () => {
        const { sync, calls } = build();
        const { a, next } = events();
        const first = next()[0]!;
        a.confirm(NOW, 'u1');
        const second = next()[0]!;
        await Promise.all([sync.handle(first), sync.handle(second)]);
        assert.equal(calls.filter(c => c.op === 'create' && c.model === 'calendar.event').length, 1);
    });

    it('formatea fechas como espera Odoo (UTC, sin milisegundos)', () => {
        assert.equal(toOdooDatetime('2026-12-02T16:05:09.123Z'), '2026-12-02 16:05:09');
    });
});

describe('JsonRpcOdooClient', () => {
    it('autentica una vez y usa execute_kw con db, uid y api key', async () => {
        const bodies: any[] = [];
        const fetchFn = async (_url: string, init: { body: string }) => {
            const body = JSON.parse(init.body);
            bodies.push(body);
            const result = body.params.service === 'common' ? 7 : 55;
            return { ok: true, status: 200, json: async () => ({ jsonrpc: '2.0', id: body.id, result }) };
        };
        const client = new JsonRpcOdooClient({ url: 'https://odoo.test/', database: 'demo', username: 'u@x', apiKey: 'KEY' }, fetchFn);
        assert.equal(await client.create('res.partner', { name: 'Ana' }), 55);
        await client.write('res.partner', [55], { phone: '1' });
        assert.deepEqual(bodies[0].params, { service: 'common', method: 'authenticate', args: ['demo', 'u@x', 'KEY', {}] });
        assert.deepEqual(bodies[1].params.args.slice(0, 5), ['demo', 7, 'KEY', 'res.partner', 'create']);
        assert.equal(bodies.filter(b => b.params.service === 'common').length, 1);
    });

    it('traduce errores de Odoo y credenciales rechazadas a OdooError', async () => {
        const reject = async () => ({ ok: true, status: 200, json: async () => ({ result: false }) });
        await assert.rejects(new JsonRpcOdooClient({ url: 'https://o.test', database: 'd', username: 'u', apiKey: 'k' }, reject).search('res.partner', []), OdooError);
        const failing = async () => ({ ok: true, status: 200, json: async () => ({ error: { message: 'Odoo Server Error', data: { message: 'Access Denied' } } }) });
        await assert.rejects(new JsonRpcOdooClient({ url: 'https://o.test', database: 'd', username: 'u', apiKey: 'k' }, failing).search('res.partner', []), /Access Denied/);
    });
});
