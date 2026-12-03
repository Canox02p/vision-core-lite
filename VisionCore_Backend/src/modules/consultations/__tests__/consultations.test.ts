import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { ForbiddenError, NotFoundError, ValidationError } from '../../../shared/domain/errors';
import type { Role } from '../../../shared/domain/role';
import { EyeMeasurement } from '../domain/eye-measurement';
import { Consultation } from '../domain/consultation';
import { RecordConsultation, ListConsultations } from '../application/use-cases/consultation-use-cases';
import type { ConsultationView } from '../application/consultation.dto';

const NOW = new Date('2026-12-01T15:00:00.000Z');
const eye = (sphere = -1.25, cylinder = -0.5, axis = 90) => ({ sphere, cylinder, axis, visualAcuity: '20/40' });
const ctx = (role: Role, userId = 'doc-1') => ({ actor: { userId, email: 'x@demo.test', role } });

describe('EyeMeasurement / Consultation (dominio)', () => {
    it('acepta valores en pasos de 0.25 dentro de rango', () => {
        const m = EyeMeasurement.create(eye(-2.75, -1.5, 180), 'ojo derecho');
        assert.deepEqual(m.toPrimitives(), { sphere: -2.75, cylinder: -1.5, axis: 180, visualAcuity: '20/40' });
    });

    it('rechaza pasos inválidos, fuera de rango y ejes no enteros', () => {
        assert.throws(() => EyeMeasurement.create(eye(-1.1), 'ojo derecho'), ValidationError);
        assert.throws(() => EyeMeasurement.create(eye(-31), 'ojo derecho'), ValidationError);
        assert.throws(() => EyeMeasurement.create(eye(0, -16), 'ojo derecho'), ValidationError);
        assert.throws(() => EyeMeasurement.create(eye(0, 0, 90.5), 'ojo derecho'), ValidationError);
        assert.throws(() => EyeMeasurement.create(eye(0, 0, 181), 'ojo derecho'), ValidationError);
    });

    it('valida adición y próxima visita futura', () => {
        const base = { id: 'c', patientId: 'p', doctorId: 'd', rightEye: eye(), leftEye: eye() };
        assert.throws(() => Consultation.record({ ...base, addition: 5.5 }, NOW), ValidationError);
        assert.throws(() => Consultation.record({ ...base, addition: 1.3 }, NOW), ValidationError);
        assert.throws(() => Consultation.record({ ...base, nextVisit: new Date('2026-11-30') }, NOW), ValidationError);
        assert.equal(Consultation.record({ ...base, addition: 2.25 }, NOW).addition, 2.25);
    });
});

describe('RecordConsultation / ListConsultations', () => {
    const build = () => {
        const saved: Consultation[] = [];
        const readModel = {
            getById: async (id: string) => {
                const c = saved.find(x => x.id === id);
                return c ? ({ id: c.id, doctor: { id: c.doctorId!, name: 'Dr.' } } as unknown as ConsultationView) : null;
            },
            list: async () => [] as ConsultationView[],
        };
        const record = new RecordConsultation({
            consultations: { save: async c => { saved.push(c); } },
            readModel,
            patients: { findActive: async id => (id === 'p1' ? { id, name: 'Ana' } : null) },
            clock: { now: () => NOW },
            ids: { next: () => 'c1' },
            events: { publish: async () => {}, subscribe: () => {} },
        });
        return { saved, record, list: new ListConsultations({ readModel }) };
    };

    it('recepción no puede registrar ni ver consultas', async () => {
        const { record, list } = build();
        await assert.rejects(record.execute({ ctx: ctx('RECEPTIONIST'), patientId: 'p1', rightEye: eye(), leftEye: eye() }), ForbiddenError);
        await assert.rejects(list.execute({ ctx: ctx('RECEPTIONIST') }), ForbiddenError);
    });

    it('el firmante es siempre el usuario de la sesión', async () => {
        const { record, saved } = build();
        await record.execute({ ctx: ctx('OPTOMETRIST', 'opto-7'), patientId: 'p1', rightEye: eye(), leftEye: eye() });
        assert.equal(saved[0]!.doctorId, 'opto-7');
        assert.equal(saved[0]!.date.getTime(), NOW.getTime());
    });

    it('paciente inexistente o archivado → NotFound', async () => {
        const { record } = build();
        await assert.rejects(record.execute({ ctx: ctx('ADMIN'), patientId: 'otro', rightEye: eye(), leftEye: eye() }), NotFoundError);
    });
});
