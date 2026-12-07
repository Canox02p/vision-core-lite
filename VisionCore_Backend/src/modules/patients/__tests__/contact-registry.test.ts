import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import type { DomainEvent } from '../../../shared/domain/domain-event';
import { Patient } from '../domain/patient';
import type { PatientRepository } from '../domain/patient.repository';
import { PatientEventNames } from '../domain/patient-events';
import { PatientContactRegistry, sameName } from '../application/patient-contact-registry';

const NOW = new Date('2026-12-07T16:00:00.000Z');

const harness = (existing: Array<{ id: string; name: string; phone: string | null; archived?: boolean }> = []) => {
    const rows = new Map<string, Patient>();
    for (const e of existing) {
        const p = Patient.register({ id: e.id, name: e.name, phone: e.phone }, NOW);
        if (e.archived) p.archive(NOW);
        rows.set(p.id, p);
    }
    const repo: PatientRepository = {
        findById: async id => rows.get(id) ?? null,
        list: async () => [...rows.values()],
        findActiveByPhoneDigits: async (digits, limit) => [...rows.values()]
            .filter(p => !p.isArchived && (p.phone ?? '').replace(/\D/g, '').endsWith(digits)).slice(0, limit),
        save: async p => { rows.set(p.id, p); },
    };
    const published: DomainEvent[] = [];
    const registry = new PatientContactRegistry({
        patients: repo,
        clock: { now: () => NOW },
        ids: { next: () => 'nuevo' },
        events: { publish: async e => { published.push(...e); }, subscribe: () => {} },
        timezone: async () => 'America/Mexico_City',
    });
    return { rows, published, registry };
};

const request = (name: string, phone: string) => ({ name, phone, email: null, channel: 'la página web' });

describe('sameName', () => {
    it('ignora acentos, mayúsculas y un segundo apellido de más', () => {
        assert.equal(sameName('Ana López', 'ana lopez'), true);
        assert.equal(sameName('Ana López Prado', 'Ana Lopez'), true);
        assert.equal(sameName('Ana López', 'Ana Martínez'), false);
        assert.equal(sameName('Ana', 'Ana López'), false, 'solo el nombre de pila no basta');
    });
});

describe('PatientContactRegistry', () => {
    it('mismo teléfono (en otro formato) y mismo nombre → usa ese expediente sin modificarlo ni publicar nada', async () => {
        const h = harness([{ id: 'p1', name: 'Ana López Prado', phone: '55-1234-5678' }]);
        const result = await h.registry.findOrRegister(request('ana lopez', '+52 55 1234 5678'));
        assert.deepEqual(result, { patientId: 'p1', created: false });
        assert.equal(h.rows.size, 1);
        assert.equal(h.rows.get('p1')?.name, 'Ana López Prado');
        assert.equal(h.published.length, 0);
    });

    it('mismo teléfono pero otro nombre → expediente nuevo con nota para revisar; publica patient.registered sin actor', async () => {
        const h = harness([{ id: 'p1', name: 'Ana López', phone: '5512345678' }]);
        const result = await h.registry.findOrRegister(request('Beto Ruiz', '5512345678'));
        assert.deepEqual(result, { patientId: 'nuevo', created: true });
        const created = h.rows.get('nuevo')!;
        assert.equal(created.name, 'Beto Ruiz');
        assert.match(created.notes ?? '', /página web.*2026-12-07.*mismo teléfono/);
        assert.deepEqual(h.published.map(e => [e.name, e.actorId]), [[PatientEventNames.Registered, null]]);
    });

    it('sin coincidencias, con varias coincidencias o con el expediente archivado → crea uno nuevo', async () => {
        assert.equal((await harness().registry.findOrRegister(request('Ana López', '5512345678'))).created, true);
        const twice = harness([{ id: 'p1', name: 'Ana López', phone: '5512345678' }, { id: 'p2', name: 'Ana López', phone: '55 1234 5678' }]);
        assert.equal((await twice.registry.findOrRegister(request('Ana López', '5512345678'))).created, true, 'ambiguo: no se adivina');
        const archived = harness([{ id: 'p1', name: 'Ana López', phone: '5512345678', archived: true }]);
        assert.equal((await archived.registry.findOrRegister(request('Ana López', '5512345678'))).created, true);
    });
});
