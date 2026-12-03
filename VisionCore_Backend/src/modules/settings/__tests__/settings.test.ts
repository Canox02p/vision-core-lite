import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { ForbiddenError, ValidationError } from '../../../shared/domain/errors';
import { BusinessHours } from '../domain/business-hours';
import { ClinicSettings } from '../domain/clinic-settings';
import { UpdateClinicSettings } from '../application/use-cases/settings-use-cases';

const MX = 'America/Mexico_City';
const at = (iso: string) => new Date(iso);
const hours = BusinessHours.standard();

describe('BusinessHours', () => {
    it('acepta una cita dentro del horario local, incluso pegada a la apertura y al cierre', () => {
        // Martes 1 dic 2026: 09:00–09:30 y 18:30–19:00 en CDMX (UTC-6).
        assert.equal(hours.violation(at('2026-12-01T15:00:00Z'), at('2026-12-01T15:30:00Z'), MX), null);
        assert.equal(hours.violation(at('2026-12-02T00:30:00Z'), at('2026-12-02T01:00:00Z'), MX), null);
    });

    it('rechaza antes de abrir, después de cerrar y en día cerrado', () => {
        assert.match(hours.violation(at('2026-12-01T14:30:00Z'), at('2026-12-01T15:00:00Z'), MX)!, /Fuera del horario.*martes de 09:00 a 19:00/);
        assert.match(hours.violation(at('2026-12-02T00:45:00Z'), at('2026-12-02T01:15:00Z'), MX)!, /Fuera del horario/);
        assert.match(hours.violation(at('2026-12-06T16:00:00Z'), at('2026-12-06T16:30:00Z'), MX)!, /no abre los domingos/);
        assert.match(hours.violation(at('2026-12-05T20:00:00Z'), at('2026-12-05T20:30:00Z'), MX)!, /sábado de 09:00 a 14:00/);
    });

    it('valida formato, orden y que abra al menos un día', () => {
        const week = (d: { open: string; close: string } | null) => [null, d, d, d, d, d, null];
        assert.throws(() => BusinessHours.create(week({ open: '9:00', close: '18:00' })), ValidationError);
        assert.throws(() => BusinessHours.create(week({ open: '18:00', close: '09:00' })), ValidationError);
        assert.throws(() => BusinessHours.create([null, null, null, null, null, null, null]), ValidationError);
        assert.throws(() => BusinessHours.create([null]), ValidationError);
    });
});

describe('ClinicSettings / UpdateClinicSettings', () => {
    const repo = () => {
        let current = ClinicSettings.create({ name: 'Óptica Demo', timezone: MX });
        return { get: async () => current, save: async (s: ClinicSettings) => { current = s; } };
    };
    const ctx = (role: 'ADMIN' | 'RECEPTIONIST') => ({ actor: { userId: 'u', email: 'e', role } });

    it('solo el administrador la cambia', async () => {
        const uc = new UpdateClinicSettings({ settings: repo(), clock: { now: () => new Date() }, events: { publish: async () => {}, subscribe: () => {} } });
        await assert.rejects(uc.execute({ ctx: ctx('RECEPTIONIST'), name: 'Otra' }), ForbiddenError);
        const view = await uc.execute({ ctx: ctx('ADMIN'), name: '  Óptica Central ', defaultAppointmentMinutes: 45 });
        assert.equal(view.name, 'Óptica Central');
        assert.equal(view.defaultAppointmentMinutes, 45);
        assert.equal(view.businessHours[0], null);
    });

    it('rechaza zona horaria y duración inválidas', () => {
        const s = ClinicSettings.create({ name: 'Demo', timezone: MX });
        assert.throws(() => s.update({ timezone: 'Luna/Base' }, new Date()), ValidationError);
        assert.throws(() => s.update({ defaultAppointmentMinutes: 33 }, new Date()), ValidationError);
    });
});
