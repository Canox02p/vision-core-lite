import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { ValidationError } from '../../../shared/domain/errors';
import { MAX_DURATION_MINUTES, MIN_DURATION_MINUTES, TimeSlot } from '../domain/time-slot';
import { TOMORROW_10, plusMinutes, throwsWith } from './support/fakes';

const slot = (startOffsetMin: number, minutes: number): TimeSlot =>
    TimeSlot.fromDuration(plusMinutes(TOMORROW_10, startOffsetMin), minutes);

describe('TimeSlot', () => {
    it('crea un intervalo válido y calcula su duración', () => {
        const s = TimeSlot.create(TOMORROW_10, plusMinutes(TOMORROW_10, 45));
        assert.equal(s.durationMinutes, 45);
        assert.equal(s.start.toISOString(), TOMORROW_10.toISOString());
    });

    it('rechaza un fin anterior o igual al inicio', () => {
        throwsWith(() => TimeSlot.create(TOMORROW_10, plusMinutes(TOMORROW_10, -30)), ValidationError, 'APPOINTMENT_END_BEFORE_START');
        throwsWith(() => TimeSlot.create(TOMORROW_10, TOMORROW_10), ValidationError, 'APPOINTMENT_END_BEFORE_START');
    });

    it('rechaza fechas inválidas', () => {
        throwsWith(() => TimeSlot.create(new Date('no-es-fecha'), TOMORROW_10), ValidationError, 'APPOINTMENT_INVALID_START');
        throwsWith(() => TimeSlot.create(TOMORROW_10, new Date(Number.NaN)), ValidationError, 'APPOINTMENT_INVALID_END');
        throwsWith(() => TimeSlot.fromDuration(TOMORROW_10, Number.NaN), ValidationError, 'APPOINTMENT_INVALID_DURATION');
    });

    it(`exige una duración entre ${MIN_DURATION_MINUTES} min y ${MAX_DURATION_MINUTES / 60} h`, () => {
        throwsWith(() => slot(0, MIN_DURATION_MINUTES - 1), ValidationError, 'APPOINTMENT_INVALID_DURATION');
        throwsWith(() => slot(0, MAX_DURATION_MINUTES + 1), ValidationError, 'APPOINTMENT_INVALID_DURATION');
        assert.equal(slot(0, MIN_DURATION_MINUTES).durationMinutes, MIN_DURATION_MINUTES);
        assert.equal(slot(0, MAX_DURATION_MINUTES).durationMinutes, MAX_DURATION_MINUTES);
    });

    it('es inmutable frente a cambios en las fechas de entrada', () => {
        const start = new Date(TOMORROW_10.getTime());
        const s = TimeSlot.create(start, plusMinutes(start, 30));
        start.setUTCHours(0);
        assert.equal(s.start.toISOString(), TOMORROW_10.toISOString());
    });

    describe('overlaps (intervalos semiabiertos)', () => {
        it('citas contiguas NO se traslapan, en ningún sentido', () => {
            const a = slot(0, 30);   // 10:00–10:30
            const b = slot(30, 30);  // 10:30–11:00
            assert.equal(a.overlaps(b), false);
            assert.equal(b.overlaps(a), false);
        });

        it('detecta traslape parcial por un minuto en cualquiera de los bordes', () => {
            const base = slot(0, 30);
            assert.equal(base.overlaps(slot(29, 30)), true);
            assert.equal(base.overlaps(slot(-29, 30)), true);
        });

        it('detecta contención e intervalos idénticos', () => {
            const big = slot(0, 120);
            const inner = slot(30, 15);
            assert.equal(big.overlaps(inner), true);
            assert.equal(inner.overlaps(big), true);
            assert.equal(big.overlaps(slot(0, 120)), true);
        });

        it('intervalos separados no se traslapan', () => {
            assert.equal(slot(0, 30).overlaps(slot(60, 30)), false);
        });
    });

    it('equals compara inicio y fin', () => {
        assert.equal(slot(0, 30).equals(slot(0, 30)), true);
        assert.equal(slot(0, 30).equals(slot(0, 31)), false);
        assert.equal(slot(0, 30).equals(slot(1, 30)), false);
    });
});
