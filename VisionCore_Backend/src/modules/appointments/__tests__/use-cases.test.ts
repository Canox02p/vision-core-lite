import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { BusinessRuleError, ConflictError, NotFoundError, ValidationError } from '../../../shared/domain/errors';
import { AppointmentEventNames } from '../domain/appointment-events';
import { AppointmentStatus } from '../domain/appointment-status';
import { IDS, NOW, TOMORROW_10, buildHarness, ctxAs, makeAppointment, plusMinutes, rejectsWith } from './support/fakes';

const recep = ctxAs('RECEPTIONIST');

describe('ScheduleAppointment', () => {
    it('agenda con duración por defecto de 30 min y publica appointment.scheduled DESPUÉS de guardar', async () => {
        const h = buildHarness();
        const view = await h.schedule.execute({ ctx: recep, patientId: IDS.patientMain, practitionerId: IDS.optometrist, startsAt: TOMORROW_10 });
        assert.equal(view.durationMinutes, 30);
        assert.equal(view.status, AppointmentStatus.SCHEDULED);
        assert.equal(view.practitioner?.name, 'Dr. Iván');
        assert.deepEqual(h.appointments.saves, [view.id]);
        assert.deepEqual(h.events.published.map(e => e.name), [AppointmentEventNames.Scheduled]);
        assert.equal(h.events.published[0]!.actorId, IDS.receptionist);
    });

    it('paciente inexistente → NotFound sin efectos', async () => {
        const h = buildHarness();
        await rejectsWith(h.schedule.execute({ ctx: recep, patientId: IDS.patientArchived, startsAt: TOMORROW_10 }), NotFoundError, 'PATIENT_NOT_FOUND');
        assert.equal(h.appointments.saves.length, 0);
        assert.equal(h.events.published.length, 0);
    });

    it('recepcionista o profesional inactivo no pueden atender citas', async () => {
        const h = buildHarness();
        await rejectsWith(h.schedule.execute({ ctx: recep, patientId: IDS.patientMain, practitionerId: IDS.receptionist, startsAt: TOMORROW_10 }),
            BusinessRuleError, 'PRACTITIONER_NOT_CLINICAL');
        await rejectsWith(h.schedule.execute({ ctx: recep, patientId: IDS.patientMain, practitionerId: IDS.inactive, startsAt: TOMORROW_10 }),
            BusinessRuleError, 'PRACTITIONER_INACTIVE');
    });

    it('detecta traslape del profesional y del paciente', async () => {
        const h = buildHarness();
        h.appointments.add(makeAppointment({ id: 'busy', startsAt: TOMORROW_10, minutes: 60 }));
        await rejectsWith(h.schedule.execute({ ctx: recep, patientId: IDS.patientOther, practitionerId: IDS.optometrist, startsAt: plusMinutes(TOMORROW_10, 30) }),
            ConflictError, 'APPOINTMENT_PRACTITIONER_BUSY');
        await rejectsWith(h.schedule.execute({ ctx: recep, patientId: IDS.patientMain, practitionerId: IDS.admin, startsAt: plusMinutes(TOMORROW_10, 30) }),
            ConflictError, 'APPOINTMENT_PATIENT_BUSY');
    });

    it('una cita contigua (termina justo cuando empieza otra) no es traslape', async () => {
        const h = buildHarness();
        h.appointments.add(makeAppointment({ id: 'busy', startsAt: TOMORROW_10, minutes: 30 }));
        const view = await h.schedule.execute({ ctx: recep, patientId: IDS.patientOther, practitionerId: IDS.optometrist, startsAt: plusMinutes(TOMORROW_10, 30) });
        assert.equal(view.status, AppointmentStatus.SCHEDULED);
    });

    it('las citas canceladas no ocupan agenda', async () => {
        const h = buildHarness();
        h.appointments.add(makeAppointment({ id: 'old', status: AppointmentStatus.CANCELLED }));
        await h.schedule.execute({ ctx: recep, patientId: IDS.patientMain, practitionerId: IDS.optometrist, startsAt: TOMORROW_10 });
    });
});

describe('UpdateAppointment', () => {
    it('al reprogramar se excluye a sí misma del traslape y vuelve a SCHEDULED', async () => {
        const h = buildHarness();
        h.appointments.add(makeAppointment({ id: 'a1', status: AppointmentStatus.CONFIRMED }));
        const view = await h.update.execute({ ctx: recep, id: 'a1', startsAt: plusMinutes(TOMORROW_10, 15) });
        assert.equal(view.status, AppointmentStatus.SCHEDULED);
        assert.equal(view.startsAt, plusMinutes(TOMORROW_10, 15).toISOString());
        assert.deepEqual(h.events.published.map(e => e.name), [AppointmentEventNames.Updated]);
    });

    it('cambiar solo las notas no reprograma (conserva CONFIRMED)', async () => {
        const h = buildHarness();
        h.appointments.add(makeAppointment({ id: 'a1', status: AppointmentStatus.CONFIRMED }));
        const view = await h.update.execute({ ctx: recep, id: 'a1', notes: 'Traer lentes actuales' });
        assert.equal(view.status, AppointmentStatus.CONFIRMED);
        assert.equal(view.notes, 'Traer lentes actuales');
    });

    it('sin cambios reales no guarda ni publica', async () => {
        const h = buildHarness();
        h.appointments.add(makeAppointment({ id: 'a1', reason: 'Revisión' }));
        await h.update.execute({ ctx: recep, id: 'a1', reason: 'Revisión' });
        assert.equal(h.appointments.saves.length, 0);
        assert.equal(h.events.published.length, 0);
    });
});

describe('Estados y cancelación', () => {
    it('confirmar, luego cancelar con motivo; una cancelada ya no se confirma', async () => {
        const h = buildHarness();
        h.appointments.add(makeAppointment({ id: 'a1' }));
        assert.equal((await h.changeStatus.execute({ ctx: recep, id: 'a1', action: 'CONFIRM' })).status, AppointmentStatus.CONFIRMED);
        const cancelled = await h.cancel.execute({ ctx: recep, id: 'a1', reason: 'El paciente avisó' });
        assert.equal(cancelled.cancelReason, 'El paciente avisó');
        await rejectsWith(h.changeStatus.execute({ ctx: recep, id: 'a1', action: 'CONFIRM' }), BusinessRuleError, 'APPOINTMENT_INVALID_TRANSITION');
    });

    it('cancelar sin motivo → ValidationError', async () => {
        const h = buildHarness();
        h.appointments.add(makeAppointment({ id: 'a1' }));
        await rejectsWith(h.cancel.execute({ ctx: recep, id: 'a1', reason: '  ' }), ValidationError, 'APPOINTMENT_CANCEL_REASON_REQUIRED');
    });

    it('cita inexistente → NotFound', async () => {
        const h = buildHarness();
        await rejectsWith(h.get.execute({ ctx: recep, id: 'nope' }), NotFoundError, 'APPOINTMENT_NOT_FOUND');
    });
});

describe('ListAppointments', () => {
    it('valida el rango (invertido o mayor a 93 días)', async () => {
        const h = buildHarness();
        await rejectsWith(h.list.execute({ ctx: recep, from: TOMORROW_10, to: NOW }), ValidationError, 'APPOINTMENT_INVALID_RANGE');
        await rejectsWith(h.list.execute({ ctx: recep, from: NOW, to: plusMinutes(NOW, 94 * 24 * 60) }), ValidationError, 'APPOINTMENT_RANGE_TOO_LARGE');
    });

    it('sin rango devuelve los próximos 7 días desde hoy', async () => {
        const h = buildHarness();
        h.appointments.add(makeAppointment({ id: 'in', startsAt: TOMORROW_10 }), makeAppointment({ id: 'out', startsAt: plusMinutes(NOW, 10 * 24 * 60) }));
        const list = await h.list.execute({ ctx: recep });
        assert.deepEqual(list.map(a => a.id), ['in']);
    });
});

describe('Horario de atención', () => {
    it('rechaza agendar fuera de horario con el motivo y sin efectos', async () => {
        const h = buildHarness({ closedReason: () => 'La clínica no abre los domingo' });
        await rejectsWith(h.schedule.execute({ ctx: recep, patientId: IDS.patientMain, startsAt: TOMORROW_10 }),
            BusinessRuleError, 'APPOINTMENT_OUTSIDE_BUSINESS_HOURS');
        assert.equal(h.appointments.saves.length, 0);
    });

    it('al reprogramar valida el nuevo horario; editar solo notas no lo revisa', async () => {
        const h = buildHarness({ closedReason: start => (start.getTime() > TOMORROW_10.getTime() ? 'Fuera del horario de atención' : null) });
        h.appointments.add(makeAppointment({ id: 'a1' }));
        await rejectsWith(h.update.execute({ ctx: recep, id: 'a1', startsAt: plusMinutes(TOMORROW_10, 60) }),
            BusinessRuleError, 'APPOINTMENT_OUTSIDE_BUSINESS_HOURS');
        const view = await h.update.execute({ ctx: recep, id: 'a1', notes: 'Solo notas' });
        assert.equal(view.notes, 'Solo notas');
    });
});
