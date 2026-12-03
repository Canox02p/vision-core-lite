import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { GetDashboardSummary } from '../application/get-dashboard-summary';
import type { AppointmentStatusName, DashboardReadModel } from '../application/ports';
import { ListPendingFollowUps } from '../../follow-ups/application/follow-up-use-cases';
import { ValidationError } from '../../../shared/domain/errors';

const MX = 'America/Mexico_City';
// Martes 1 dic 2026, 23:30 en CDMX = miércoles 05:30 UTC: debe contar como martes.
const NOW = new Date('2026-12-02T05:30:00Z');
const ctx = { actor: { userId: 'u', email: 'e', role: 'RECEPTIONIST' as const } };
const appt = (iso: string, status: AppointmentStatusName) => ({ startsAt: new Date(iso), status });

describe('GetDashboardSummary', () => {
    const build = (week: Array<{ startsAt: Date; status: AppointmentStatusName }>, window = week) => {
        const calls: Array<[string, string]> = [];
        const readModel: DashboardReadModel = {
            appointmentsStartingBetween: async (from, to) => { calls.push([from.toISOString(), to.toISOString()]); return calls.length === 1 ? week : window; },
            countNewPatients: async () => 4,
            countConsultations: async () => 7,
            upcoming: async () => [],
        };
        const uc = new GetDashboardSummary({ readModel, clinic: { timezone: async () => MX }, followUps: { count: async () => 3 }, clock: { now: () => NOW } });
        return { uc, calls };
    };

    it('agrupa la semana (lunes a domingo) y "hoy" en hora de la clínica', async () => {
        const { uc, calls } = build([
            appt('2026-12-01T15:00:00Z', 'COMPLETED'),   // martes 09:00
            appt('2026-12-02T03:00:00Z', 'SCHEDULED'),   // martes 21:00 local (miércoles en UTC)
            appt('2026-12-02T16:00:00Z', 'CONFIRMED'),   // miércoles
            appt('2026-11-30T18:00:00Z', 'NO_SHOW'),     // lunes
            appt('2026-12-03T18:00:00Z', 'CANCELLED'),   // jueves
        ]);
        const s = await uc.execute({ ctx });
        assert.deepEqual(calls[0], ['2026-11-30T06:00:00.000Z', '2026-12-07T06:00:00.000Z']);
        assert.equal(s.week.days.length, 7);
        assert.equal(s.week.days[0]!.date, '2026-11-30');
        assert.deepEqual(s.today, { total: 2, pending: 1, completed: 1, noShow: 0, cancelled: 0 });
        assert.deepEqual(s.week.days.map(d => d.total), [1, 2, 1, 1, 0, 0, 0]);
        assert.equal(s.week.total, 5);
        assert.deepEqual(s.month, { newPatients: 4, consultations: 7 });
        assert.equal(s.pendingFollowUps, 3);
    });

    it('tasa de inasistencia sobre atendidas + inasistencias; null sin datos', async () => {
        const window = [appt('2026-11-20T16:00:00Z', 'COMPLETED'), appt('2026-11-21T16:00:00Z', 'COMPLETED'),
            appt('2026-11-22T16:00:00Z', 'COMPLETED'), appt('2026-11-23T16:00:00Z', 'NO_SHOW'), appt('2026-11-24T16:00:00Z', 'CANCELLED')];
        assert.equal((await build([], window).uc.execute({ ctx })).noShowRate.rate, 0.25);
        assert.equal((await build([], []).uc.execute({ ctx })).noShowRate.rate, null);
    });
});

describe('ListPendingFollowUps', () => {
    it('calcula días restantes en hora local, marca vencidas y valida el horizonte', async () => {
        let asked: { until: Date; now: Date } | null = null;
        const uc = new ListPendingFollowUps({
            followUps: {
                listDue: async q => { asked = q; return [
                    { patient: { id: 'p1', name: 'A', phone: null, email: null }, lastConsultationAt: new Date('2026-06-01T15:00:00Z'), nextVisit: new Date('2026-11-28T12:00:00Z') },
                    { patient: { id: 'p2', name: 'B', phone: null, email: null }, lastConsultationAt: new Date('2026-06-01T15:00:00Z'), nextVisit: new Date('2026-12-10T12:00:00Z') },
                ]; },
                countDue: async () => 0,
            },
            clinic: { timezone: async () => MX },
            clock: { now: () => NOW },
        });
        const list = await uc.execute({ ctx, days: 30 });
        assert.deepEqual(list.map(f => [f.daysUntil, f.status]), [[-3, 'OVERDUE'], [9, 'DUE']]);
        // Hoy es 1 dic (local): el horizonte termina al inicio del 1 de enero local.
        assert.equal(asked!.until.toISOString(), '2027-01-01T06:00:00.000Z');
        await assert.rejects(uc.execute({ ctx, days: 400 }), ValidationError);
    });
});
