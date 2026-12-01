import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { BusinessRuleError, ValidationError } from '../../../shared/domain/errors';
import { Appointment, EARLY_COMPLETION_MINUTES, PAST_SCHEDULING_GRACE_MINUTES } from '../domain/appointment';
import { AppointmentEventNames } from '../domain/appointment-events';
import { AppointmentStatus } from '../domain/appointment-status';
import { TimeSlot } from '../domain/time-slot';
import { IDS, NOW, TOMORROW_10, makeAppointment, plusMinutes, throwsWith } from './support/fakes';

const ACTOR = IDS.admin;

const scheduleAt = (start: Date, extra: { reason?: string | null; notes?: string | null } = {}): Appointment =>
    Appointment.schedule({
        id: 'appt-1',
        patientId: IDS.patientMain,
        practitionerId: IDS.optometrist,
        slot: TimeSlot.fromDuration(start, 30),
        createdById: ACTOR,
        ...extra,
    }, NOW);

/** Cita activa en el estado indicado, con su cola de eventos vacía. */
const existing = (status: AppointmentStatus = AppointmentStatus.SCHEDULED, startsAt: Date = TOMORROW_10): Appointment =>
    makeAppointment({ status, startsAt });

const FINAL_STATUSES = [AppointmentStatus.COMPLETED, AppointmentStatus.CANCELLED, AppointmentStatus.NO_SHOW] as const;

describe('Appointment.schedule', () => {
    it('nace SCHEDULED y emite appointment.scheduled con la foto de la cita', () => {
        const a = scheduleAt(TOMORROW_10, { reason: '  Revisión anual  ', notes: '   ' });
        assert.equal(a.status, AppointmentStatus.SCHEDULED);
        assert.equal(a.reason, 'Revisión anual');
        assert.equal(a.notes, null, 'texto vacío se guarda como null');
        assert.equal(a.createdAt.getTime(), NOW.getTime());

        const events = a.pullEvents();
        assert.equal(events.length, 1);
        const [event] = events;
        assert.ok(event);
        assert.equal(event.name, AppointmentEventNames.Scheduled);
        assert.equal(event.actorId, ACTOR);
        assert.equal(event.payload.appointment.startsAt, TOMORROW_10.toISOString());
        assert.equal(event.payload.appointment.status, AppointmentStatus.SCHEDULED);
    });

    it(`no permite agendar en el pasado más allá del margen de ${PAST_SCHEDULING_GRACE_MINUTES} min`, () => {
        throwsWith(
            () => scheduleAt(plusMinutes(NOW, -(PAST_SCHEDULING_GRACE_MINUTES + 1))),
            BusinessRuleError,
            'APPOINTMENT_IN_PAST',
        );
        // Justo en el margen sí se permite (paciente que llega sin cita).
        assert.doesNotThrow(() => scheduleAt(plusMinutes(NOW, -PAST_SCHEDULING_GRACE_MINUTES)));
        assert.doesNotThrow(() => scheduleAt(NOW));
    });

    it('rechaza textos demasiado largos', () => {
        throwsWith(() => scheduleAt(TOMORROW_10, { reason: 'x'.repeat(201) }), ValidationError, 'APPOINTMENT_TEXT_TOO_LONG');
        throwsWith(() => scheduleAt(TOMORROW_10, { notes: 'x'.repeat(2001) }), ValidationError, 'APPOINTMENT_TEXT_TOO_LONG');
    });

    it('restore no emite eventos', () => {
        assert.deepEqual(existing().pullEvents(), []);
    });
});

describe('Appointment: transiciones válidas', () => {
    it('confirm: SCHEDULED → CONFIRMED', () => {
        const a = existing();
        a.confirm(NOW, ACTOR);
        assert.equal(a.status, AppointmentStatus.CONFIRMED);
        const [event] = a.pullEvents();
        assert.equal(event?.name, AppointmentEventNames.StatusChanged);
        assert.equal(event?.payload.previousStatus, AppointmentStatus.SCHEDULED);
        assert.equal(a.updatedAt.getTime(), NOW.getTime());
    });

    for (const from of [AppointmentStatus.SCHEDULED, AppointmentStatus.CONFIRMED]) {
        it(`complete: ${from} → COMPLETED`, () => {
            const a = existing(from, plusMinutes(NOW, -10));
            a.complete(NOW, ACTOR);
            assert.equal(a.status, AppointmentStatus.COMPLETED);
            assert.equal(a.pullEvents()[0]?.payload.previousStatus, from);
        });

        it(`markNoShow: ${from} → NO_SHOW`, () => {
            const a = existing(from, plusMinutes(NOW, -10));
            a.markNoShow(NOW, ACTOR);
            assert.equal(a.status, AppointmentStatus.NO_SHOW);
            assert.equal(a.pullEvents()[0]?.name, AppointmentEventNames.StatusChanged);
        });

        it(`cancel: ${from} → CANCELLED con motivo y fecha`, () => {
            const a = existing(from);
            a.cancel('  El paciente se enfermó ', NOW, ACTOR);
            assert.equal(a.status, AppointmentStatus.CANCELLED);
            assert.equal(a.cancelReason, 'El paciente se enfermó');
            assert.equal(a.cancelledAt?.getTime(), NOW.getTime());
            const [event] = a.pullEvents();
            assert.equal(event?.name, AppointmentEventNames.Cancelled);
            assert.equal(event?.payload.previousStatus, from);
        });
    }
});

describe('Appointment: transiciones inválidas', () => {
    it('confirm solo desde SCHEDULED', () => {
        throwsWith(() => existing(AppointmentStatus.CONFIRMED).confirm(NOW, ACTOR), BusinessRuleError, 'APPOINTMENT_INVALID_TRANSITION');
    });

    for (const status of FINAL_STATUSES) {
        it(`${status} es final: ninguna operación la modifica`, () => {
            const past = plusMinutes(NOW, -120);
            const a = existing(status, past);
            const newSlot = TimeSlot.fromDuration(plusMinutes(TOMORROW_10, 60), 30);
            const attempts: Array<[string, () => void]> = [
                ['confirm', () => a.confirm(NOW, ACTOR)],
                ['complete', () => a.complete(NOW, ACTOR)],
                ['markNoShow', () => a.markNoShow(NOW, ACTOR)],
                ['cancel', () => a.cancel('Motivo válido', NOW, ACTOR)],
                ['reschedule', () => a.reschedule(newSlot, a.practitionerId, NOW, ACTOR)],
                ['updateDetails', () => a.updateDetails({ notes: 'nuevas notas' }, NOW, ACTOR)],
            ];
            for (const [name, attempt] of attempts) {
                throwsWith(attempt, BusinessRuleError, 'APPOINTMENT_INVALID_TRANSITION');
                assert.equal(a.status, status, `${name} no debe cambiar el estado`);
            }
            assert.deepEqual(a.pullEvents(), []);
        });
    }
});

describe('Appointment: ventanas de tiempo', () => {
    it(`complete se permite desde ${EARLY_COMPLETION_MINUTES} min antes del inicio`, () => {
        const start = plusMinutes(NOW, EARLY_COMPLETION_MINUTES);
        assert.doesNotThrow(() => existing(AppointmentStatus.SCHEDULED, start).complete(NOW, ACTOR));

        const tooEarly = existing(AppointmentStatus.SCHEDULED, plusMinutes(NOW, EARLY_COMPLETION_MINUTES + 1));
        throwsWith(() => tooEarly.complete(NOW, ACTOR), BusinessRuleError, 'APPOINTMENT_NOT_STARTED');
        assert.equal(tooEarly.status, AppointmentStatus.SCHEDULED);
    });

    it('markNoShow falla antes de la hora de la cita y procede justo a la hora', () => {
        const future = existing(AppointmentStatus.CONFIRMED, plusMinutes(NOW, 1));
        throwsWith(() => future.markNoShow(NOW, ACTOR), BusinessRuleError, 'APPOINTMENT_NOT_STARTED');
        assert.equal(future.status, AppointmentStatus.CONFIRMED);

        const now = existing(AppointmentStatus.CONFIRMED, NOW);
        now.markNoShow(NOW, ACTOR);
        assert.equal(now.status, AppointmentStatus.NO_SHOW);
    });
});

describe('Appointment.cancel', () => {
    for (const reason of ['', '   ', 'no']) {
        it(`exige motivo (rechaza ${JSON.stringify(reason)})`, () => {
            const a = existing();
            throwsWith(() => a.cancel(reason, NOW, ACTOR), ValidationError, 'APPOINTMENT_CANCEL_REASON_REQUIRED');
            assert.equal(a.status, AppointmentStatus.SCHEDULED);
            assert.deepEqual(a.pullEvents(), []);
        });
    }
});

describe('Appointment.reschedule', () => {
    it('una cita confirmada vuelve a SCHEDULED y emite appointment.updated con el horario anterior', () => {
        const a = existing(AppointmentStatus.CONFIRMED);
        const previous = a.slot;
        const next = TimeSlot.fromDuration(plusMinutes(TOMORROW_10, 120), 45);

        a.reschedule(next, a.practitionerId, NOW, ACTOR);

        assert.equal(a.status, AppointmentStatus.SCHEDULED);
        assert.ok(a.slot.equals(next));
        const events = a.pullEvents();
        assert.equal(events.length, 1);
        const [event] = events;
        assert.equal(event?.name, AppointmentEventNames.Updated);
        assert.equal(event?.payload.previousStatus, AppointmentStatus.CONFIRMED);
        assert.equal(event?.payload.previousStartsAt, previous.start.toISOString());
        assert.equal(event?.payload.previousEndsAt, previous.end.toISOString());
        assert.equal(event?.payload.appointment.startsAt, next.start.toISOString());
    });

    it('cambiar solo el profesional también reprograma', () => {
        const a = existing(AppointmentStatus.CONFIRMED);
        a.reschedule(a.slot, IDS.admin, NOW, ACTOR);
        assert.equal(a.practitionerId, IDS.admin);
        assert.equal(a.status, AppointmentStatus.SCHEDULED);
        assert.equal(a.pullEvents()[0]?.name, AppointmentEventNames.Updated);
    });

    it('sin cambios reales no hace nada (sigue confirmada, sin eventos)', () => {
        const a = existing(AppointmentStatus.CONFIRMED);
        a.reschedule(TimeSlot.create(a.slot.start, a.slot.end), a.practitionerId, NOW, ACTOR);
        assert.equal(a.status, AppointmentStatus.CONFIRMED);
        assert.deepEqual(a.pullEvents(), []);
    });

    it('no permite mover una cita al pasado', () => {
        const a = existing();
        const past = TimeSlot.fromDuration(plusMinutes(NOW, -(PAST_SCHEDULING_GRACE_MINUTES + 5)), 30);
        throwsWith(() => a.reschedule(past, a.practitionerId, NOW, ACTOR), BusinessRuleError, 'APPOINTMENT_IN_PAST');
        assert.ok(a.slot.start.getTime() === TOMORROW_10.getTime());
    });
});

describe('Appointment.updateDetails', () => {
    it('editar notas no cambia el estado pero emite appointment.updated', () => {
        const a = existing(AppointmentStatus.CONFIRMED);
        a.updateDetails({ notes: 'Traer lentes actuales' }, NOW, ACTOR);
        assert.equal(a.status, AppointmentStatus.CONFIRMED);
        assert.equal(a.notes, 'Traer lentes actuales');
        assert.equal(a.pullEvents()[0]?.name, AppointmentEventNames.Updated);
    });

    it('sin cambios no emite eventos', () => {
        const a = existing();
        a.updateDetails({ reason: a.reason, notes: undefined }, NOW, ACTOR);
        assert.deepEqual(a.pullEvents(), []);
    });
});

describe('Appointment.pullEvents', () => {
    it('entrega los eventos en orden y vacía la cola', () => {
        const a = scheduleAt(TOMORROW_10);
        a.confirm(NOW, ACTOR);
        assert.deepEqual(a.pullEvents().map(e => e.name), [AppointmentEventNames.Scheduled, AppointmentEventNames.StatusChanged]);
        assert.deepEqual(a.pullEvents(), []);
    });
});
