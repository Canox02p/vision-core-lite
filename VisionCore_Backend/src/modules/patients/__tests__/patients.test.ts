import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { BusinessRuleError, ForbiddenError, ValidationError } from '../../../shared/domain/errors';
import type { Role } from '../../../shared/domain/role';
import { Patient } from '../domain/patient';
import type { PatientRepository } from '../domain/patient.repository';
import { ArchivePatient, RegisterPatient, UpdatePatient } from '../application/use-cases/patient-use-cases';

const NOW = new Date('2026-12-01T15:00:00.000Z');
const ctx = (role: Role) => ({ actor: { userId: 'u1', email: 'u@demo.test', role } });
const d = (iso: string) => new Date(`${iso}T00:00:00.000Z`);

const repo = () => {
    const rows = new Map<string, Patient>();
    const r: PatientRepository & { rows: typeof rows } = {
        rows,
        findById: async id => rows.get(id) ?? null,
        list: async () => [...rows.values()],
        findActiveByPhoneDigits: async (digits, limit) => [...rows.values()]
            .filter(p => !p.isArchived && (p.phone ?? '').replace(/\D/g, '').endsWith(digits)).slice(0, limit),
        save: async p => { rows.set(p.id, p); },
    };
    return r;
};
const published: string[] = [];
const events = { publish: async (list: readonly { name: string }[]) => { published.push(...list.map(e => e.name)); }, subscribe: () => {} };
const deps = () => ({ patients: repo(), clock: { now: () => NOW }, ids: { next: () => 'p1' }, events });

describe('Patient (dominio)', () => {
    it('normaliza nombre, correo y textos vacíos', () => {
        const p = Patient.register({ id: 'p1', name: '  Ana   López  ', email: ' ANA@Demo.Test ', phone: '  ', notes: '' }, NOW);
        assert.equal(p.name, 'Ana López');
        assert.equal(p.email, 'ana@demo.test');
        assert.equal(p.phone, null);
        assert.equal(p.notes, null);
    });

    it('rechaza nombre vacío y nacimiento futuro o anterior a 1900', () => {
        assert.throws(() => Patient.register({ id: 'p', name: ' ' }, NOW), ValidationError);
        assert.throws(() => Patient.register({ id: 'p', name: 'Ana', birthDate: d('2027-01-01') }, NOW), ValidationError);
        assert.throws(() => Patient.register({ id: 'p', name: 'Ana', birthDate: d('1899-12-31') }, NOW), ValidationError);
    });

    it('calcula la edad cumplida respetando el cumpleaños', () => {
        assert.equal(Patient.register({ id: 'p', name: 'Ana', birthDate: d('1990-12-01') }, NOW).ageAt(NOW), 36);
        assert.equal(Patient.register({ id: 'p', name: 'Ana', birthDate: d('1990-12-02') }, NOW).ageAt(NOW), 35);
    });

    it('un archivado no se edita ni se vuelve a archivar', () => {
        const p = Patient.register({ id: 'p', name: 'Ana' }, NOW);
        p.archive(NOW);
        assert.throws(() => p.update({ notes: 'x' }, NOW), BusinessRuleError);
        assert.throws(() => p.archive(NOW), BusinessRuleError);
    });
});

describe('Casos de uso de pacientes', () => {
    it('registra y devuelve la vista con fecha AAAA-MM-DD y edad', async () => {
        const dp = deps();
        const view = await new RegisterPatient(dp).execute({ ctx: ctx('RECEPTIONIST'), name: 'Ana', birthDate: d('2000-06-15') });
        assert.equal(view.birthDate, '2000-06-15');
        assert.equal(view.age, 26);
        assert.ok(dp.patients.rows.has('p1'));
        assert.equal(published.at(-1), 'patient.registered');
    });

    it('actualiza solo los campos enviados', async () => {
        const dp = deps();
        await new RegisterPatient(dp).execute({ ctx: ctx('RECEPTIONIST'), name: 'Ana', phone: '555' });
        const view = await new UpdatePatient(dp).execute({ ctx: ctx('RECEPTIONIST'), id: 'p1', notes: 'Alergia' });
        assert.equal(view.phone, '555');
        assert.equal(view.notes, 'Alergia');
    });

    it('solo el administrador archiva', async () => {
        const dp = deps();
        await new RegisterPatient(dp).execute({ ctx: ctx('RECEPTIONIST'), name: 'Ana' });
        await assert.rejects(new ArchivePatient(dp).execute({ ctx: ctx('RECEPTIONIST'), id: 'p1' }), ForbiddenError);
        const view = await new ArchivePatient(dp).execute({ ctx: ctx('ADMIN'), id: 'p1' });
        assert.ok(view.archivedAt);
    });
});
