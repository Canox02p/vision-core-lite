import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
    addZonedDays, daysBetweenKeys, isValidTimeZone, startOfZonedDay, startOfZonedMonth, startOfZonedWeek,
    zonedDateKey, zonedMinutesOfDay, zonedParts, zonedTimeToUtc,
} from '../domain/zoned-time';

const MX = 'America/Mexico_City'; // UTC-6, sin horario de verano desde 2022
const NY = 'America/New_York';

describe('zoned-time', () => {
    it('convierte hora local ↔ UTC en la zona de la clínica', () => {
        assert.equal(zonedTimeToUtc(2026, 12, 1, 9, 0, MX).toISOString(), '2026-12-01T15:00:00.000Z');
        const p = zonedParts(new Date('2026-12-02T03:30:00Z'), MX);
        assert.deepEqual([p.year, p.month, p.day, p.hour, p.minute, p.weekday], [2026, 12, 1, 21, 30, 2]);
    });

    it('a las 23:30 locales todavía es "hoy" aunque en UTC ya sea mañana', () => {
        const late = new Date('2026-12-02T05:30:00Z'); // 23:30 del 1 de diciembre en CDMX
        assert.equal(zonedDateKey(late, MX), '2026-12-01');
        assert.equal(startOfZonedDay(late, MX).toISOString(), '2026-12-01T06:00:00.000Z');
    });

    it('semana desde el lunes, mes desde el día 1 y suma de días', () => {
        const tue = new Date('2026-12-01T18:00:00Z');
        assert.equal(startOfZonedWeek(tue, MX).toISOString(), '2026-11-30T06:00:00.000Z');
        assert.equal(startOfZonedMonth(tue, MX).toISOString(), '2026-12-01T06:00:00.000Z');
        assert.equal(addZonedDays(tue, 1, MX).toISOString(), '2026-12-02T06:00:00.000Z');
        assert.equal(addZonedDays(tue, -1, MX).toISOString(), '2026-11-30T06:00:00.000Z');
    });

    it('respeta el cambio de horario de verano (Nueva York, 8 de marzo de 2026)', () => {
        assert.equal(zonedTimeToUtc(2026, 3, 8, 12, 0, NY).toISOString(), '2026-03-08T16:00:00.000Z');
        assert.equal(zonedTimeToUtc(2026, 3, 7, 12, 0, NY).toISOString(), '2026-03-07T17:00:00.000Z');
        assert.equal(addZonedDays(new Date('2026-03-07T17:00:00Z'), 1, NY).toISOString(), '2026-03-08T05:00:00.000Z');
    });

    it('minutos del día, diferencia de días y validación de zona', () => {
        assert.equal(zonedMinutesOfDay(new Date('2026-12-01T15:45:00Z'), MX), 9 * 60 + 45);
        assert.equal(daysBetweenKeys('2026-11-28', '2026-12-01'), 3);
        assert.equal(isValidTimeZone(MX), true);
        assert.equal(isValidTimeZone('Marte/Olympus'), false);
    });
});
