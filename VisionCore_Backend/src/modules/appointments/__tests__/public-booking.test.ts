import { after, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import express from 'express';
import { BusinessRuleError, ConflictError, ValidationError } from '../../../shared/domain/errors';
import { errorHandler } from '../../../shared/http/error-handler';
import { AppointmentEventNames } from '../domain/appointment-events';
import { AppointmentStatus } from '../domain/appointment-status';
import type { AppointmentListQuery } from '../application/ports/appointment-read-model';
import type { PatientSummary } from '../application/ports/patient-directory';
import type { PractitionerDirectory, PractitionerSummary } from '../application/ports/practitioner-directory';
import type { BookingRules } from '../application/ports/booking-calendar';
import type { PatientRegistry } from '../application/ports/patient-registry';
import { GetPublicAvailability, RequestPublicAppointment } from '../application/use-cases/public-booking';
import { PublicBookingController } from '../http/public-booking.controller';
import { createPublicBookingRouter } from '../http/public-booking.routes';
import { IDS, InMemoryAppointments, NOW, SpyEventBus, makeAppointment, rejectsWith } from './support/fakes';

// NOW = martes 1 de diciembre de 2026, 09:00 en CDMX (UTC-6).
const local = (day: number, hh: number, mm = 0) => new Date(Date.UTC(2026, 11, day, hh + 6, mm));
const WEDNESDAY = '2026-12-02';
const SUNDAY = '2026-12-06';

const weekday = { open: '09:00', close: '19:00' };
const RULES: BookingRules = {
    timezone: 'America/Mexico_City',
    defaultAppointmentMinutes: 30,
    weeklyHours: [null, weekday, weekday, weekday, weekday, weekday, { open: '09:00', close: '14:00' }],
};

/** El doble de la agenda, respetando el filtro de estados y el límite (como el read model real). */
class Appointments extends InMemoryAppointments {
    override async list(q: AppointmentListQuery) {
        const all = await super.list(q);
        return all.filter(v => !q.statuses || q.statuses.includes(v.status)).slice(0, q.limit);
    }
}

const harness = () => {
    const patients = new Map<string, PatientSummary>([
        [IDS.patientMain, { id: IDS.patientMain, name: 'Mariana Solís', phone: '5512345678', email: null }],
        [IDS.patientOther, { id: IDS.patientOther, name: 'Joaquín Ferrer', phone: '5500001111', email: null }],
    ]);
    const practitioners = new Map<string, PractitionerSummary>([
        [IDS.optometrist, { id: IDS.optometrist, name: 'Dr. Iván', role: 'OPTOMETRIST', active: true }],
        [IDS.admin, { id: IDS.admin, name: 'Laura Admin', role: 'ADMIN', active: true }],
    ]);
    const appointments = new Appointments(patients, practitioners);
    const events = new SpyEventBus();
    const registrations: Array<{ name: string; phone: string; email: string | null }> = [];
    let patientSeq = 0;
    const registry: PatientRegistry = {
        findOrRegister: async input => {
            registrations.push(input);
            const existing = [...patients.values()].find(p => p.phone === input.phone);
            if (existing) return { patientId: existing.id, created: false };
            const id = `p-web-${++patientSeq}`;
            patients.set(id, { id, name: input.name, phone: input.phone, email: input.email });
            return { patientId: id, created: true };
        },
    };
    const practitionerDir: PractitionerDirectory = {
        findById: async id => practitioners.get(id) ?? null,
        listEligible: async () => [...practitioners.values()],
    };
    const clock = { now: () => NOW };
    let seq = 0;
    const deps = {
        calendar: { snapshot: async () => RULES },
        readModel: appointments,
        practitioners: practitionerDir,
        clock,
    };
    return {
        appointments, events, registrations, practitioners,
        availability: new GetPublicAvailability(deps),
        request: new RequestPublicAppointment({
            ...deps, appointments, events, patients: registry,
            openingHours: { violation: async () => null },
            ids: { next: () => `aaaaaaaa-0000-4000-8000-${String(++seq).padStart(12, '0')}` },
        }),
    };
};

const ana = { name: 'Ana López', phone: '55 9876 5432', email: 'ana@correo.test' };

describe('GetPublicAvailability', () => {
    it('ofrece cada 30 min dentro del horario; la última cita termina al cierre', async () => {
        const h = harness();
        const day = await h.availability.execute({ date: WEDNESDAY });
        assert.equal(day.open, true);
        assert.deepEqual(day.hours, weekday);
        assert.equal(day.durationMinutes, 30);
        assert.equal(day.slots.length, 20);
        assert.equal(day.slots[0]?.time, '09:00');
        assert.equal(day.slots[0]?.startsAt, local(2, 9).toISOString());
        assert.equal(day.slots.at(-1)?.time, '18:30');
        assert.equal('practitionerId' in day.slots[0]!, false, 'no revela quién atiende');
    });

    it('un horario sigue libre mientras quede un profesional sin cita; si todos están ocupados, desaparece', async () => {
        const h = harness();
        h.appointments.add(makeAppointment({ id: 'a1', practitionerId: IDS.optometrist, startsAt: local(2, 10) }));
        assert.ok((await h.availability.execute({ date: WEDNESDAY })).slots.some(s => s.time === '10:00'));
        h.appointments.add(makeAppointment({ id: 'a2', practitionerId: IDS.admin, patientId: IDS.patientOther, startsAt: local(2, 10) }));
        const slots = (await h.availability.execute({ date: WEDNESDAY })).slots.map(s => s.time);
        assert.ok(!slots.includes('10:00'));
        assert.ok(slots.includes('09:30') && slots.includes('10:30'), 'las citas contiguas no estorban');
    });

    it('una cita sin profesional asignado también ocupa un lugar; las canceladas no', async () => {
        const h = harness();
        h.appointments.add(makeAppointment({ id: 'a1', practitionerId: IDS.optometrist, startsAt: local(2, 11) }));
        h.appointments.add(makeAppointment({ id: 'a2', practitionerId: null, patientId: IDS.patientOther, startsAt: local(2, 11) }));
        h.appointments.add(makeAppointment({ id: 'a3', practitionerId: IDS.admin, startsAt: local(2, 12), status: AppointmentStatus.CANCELLED }));
        h.appointments.add(makeAppointment({ id: 'a4', practitionerId: IDS.optometrist, startsAt: local(2, 12), status: AppointmentStatus.CANCELLED }));
        const slots = (await h.availability.execute({ date: WEDNESDAY })).slots.map(s => s.time);
        assert.ok(!slots.includes('11:00'));
        assert.ok(slots.includes('12:00'));
    });

    it('hoy solo ofrece horarios con al menos una hora de anticipación', async () => {
        const h = harness();
        const today = await h.availability.execute({ date: '2026-12-01' });
        assert.equal(today.slots[0]?.time, '10:00', 'son las 09:00: lo más pronto es a las 10:00');
    });

    it('día cerrado → sin horarios; fechas pasadas, muy lejanas o inválidas se rechazan', async () => {
        const h = harness();
        assert.deepEqual(await h.availability.execute({ date: SUNDAY }).then(d => [d.open, d.slots.length]), [false, 0]);
        await rejectsWith(h.availability.execute({ date: '2026-11-30' }), ValidationError, 'BOOKING_DATE_IN_PAST');
        await rejectsWith(h.availability.execute({ date: '2027-03-01' }), ValidationError, 'BOOKING_DATE_TOO_FAR');
        await rejectsWith(h.availability.execute({ date: '2026-02-30' }), ValidationError, 'BOOKING_DATE_INVALID');
    });
});

describe('RequestPublicAppointment', () => {
    it('agenda en un horario libre, asigna un profesional libre y publica appointment.scheduled sin actor', async () => {
        const h = harness();
        h.appointments.add(makeAppointment({ id: 'busy', practitionerId: IDS.optometrist, startsAt: local(2, 10) }));
        const confirmation = await h.request.execute({ ...ana, date: WEDNESDAY, time: '10:00', reason: 'Examen de la vista' });

        assert.deepEqual(Object.keys(confirmation).sort(), ['date', 'durationMinutes', 'endsAt', 'reference', 'startsAt', 'status', 'time'],
            'la respuesta no incluye datos del expediente');
        assert.equal(confirmation.status, AppointmentStatus.SCHEDULED);
        assert.equal(confirmation.startsAt, local(2, 10).toISOString());
        assert.match(confirmation.reference, /^[0-9A-F]{8}$/);

        const saved = [...h.appointments.rows.values()].find(a => a.id !== 'busy')!;
        assert.equal(saved.practitionerId, IDS.admin, 'el optometrista estaba ocupado');
        assert.equal(saved.createdById, null);
        assert.equal(saved.reason, 'Examen de la vista');
        assert.match(saved.notes ?? '', /página web/);
        assert.deepEqual(h.events.published.map(e => [e.name, e.actorId]), [[AppointmentEventNames.Scheduled, null]]);
        assert.deepEqual(h.registrations, [{ name: 'Ana López', phone: '55 9876 5432', email: 'ana@correo.test', channel: 'la página web' }]);
    });

    it('rechaza un horario ocupado, uno que no está en la lista y un día cerrado, sin crear nada', async () => {
        const h = harness();
        h.appointments.add(makeAppointment({ id: 'a1', practitionerId: IDS.optometrist, startsAt: local(2, 10) }));
        h.appointments.add(makeAppointment({ id: 'a2', practitionerId: IDS.admin, patientId: IDS.patientOther, startsAt: local(2, 10) }));
        await rejectsWith(h.request.execute({ ...ana, date: WEDNESDAY, time: '10:00' }), ConflictError, 'BOOKING_SLOT_UNAVAILABLE');
        await rejectsWith(h.request.execute({ ...ana, date: WEDNESDAY, time: '10:15' }), ConflictError, 'BOOKING_SLOT_UNAVAILABLE');
        await rejectsWith(h.request.execute({ ...ana, date: SUNDAY, time: '10:00' }), BusinessRuleError, 'BOOKING_CLINIC_CLOSED');
        assert.equal(h.events.published.length, 0);
        assert.equal(h.registrations.length, 0, 'no se toca el expediente si el horario no sirve');
    });

    it('valida los datos de contacto y el formato de la hora', async () => {
        const h = harness();
        await rejectsWith(h.request.execute({ ...ana, phone: '123', date: WEDNESDAY, time: '10:00' }), ValidationError, 'BOOKING_PHONE_INVALID');
        await rejectsWith(h.request.execute({ ...ana, name: ' ', date: WEDNESDAY, time: '10:00' }), ValidationError, 'BOOKING_NAME_REQUIRED');
        await rejectsWith(h.request.execute({ ...ana, email: 'no-es-correo', date: WEDNESDAY, time: '10:00' }), ValidationError, 'BOOKING_EMAIL_INVALID');
        await rejectsWith(h.request.execute({ ...ana, date: WEDNESDAY, time: '9am' }), ValidationError, 'BOOKING_TIME_INVALID');
    });

    it('limita las citas pendientes por persona', async () => {
        const h = harness();
        for (const [i, time] of ['09:00', '11:00', '13:00'].entries()) {
            const c = await h.request.execute({ ...ana, date: WEDNESDAY, time });
            assert.ok(c.reference, `solicitud ${i + 1}`);
        }
        await rejectsWith(h.request.execute({ ...ana, date: WEDNESDAY, time: '15:00' }), BusinessRuleError, 'BOOKING_LIMIT_REACHED');
    });

    it('dos solicitudes simultáneas por el último lugar: solo una gana', async () => {
        const h = harness();
        h.appointments.add(makeAppointment({ id: 'a1', practitionerId: IDS.optometrist, startsAt: local(2, 16) }));
        const results = await Promise.allSettled([
            h.request.execute({ ...ana, date: WEDNESDAY, time: '16:00' }),
            h.request.execute({ name: 'Beto Ruiz', phone: '5511112222', date: WEDNESDAY, time: '16:00' }),
        ]);
        assert.deepEqual(results.map(r => r.status).sort(), ['fulfilled', 'rejected']);
        const rejected = results.find(r => r.status === 'rejected') as PromiseRejectedResult;
        assert.ok(rejected.reason instanceof ConflictError);
    });
});

describe('Rutas públicas de la agenda (HTTP)', () => {
    let server: Server;
    let base: string;

    before(async () => {
        const h = harness();
        const app = express();
        app.use(express.json());
        app.use('/api/public', createPublicBookingRouter(new PublicBookingController({ availability: h.availability, request: h.request })));
        app.use(errorHandler);
        server = createServer(app);
        await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve));
        base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api/public`;
    });
    after(() => new Promise<void>(resolve => server.close(() => resolve())));

    const post = (body: unknown) => fetch(`${base}/appointments`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });

    it('horarios: valida la fecha y responde con el sobre estándar', async () => {
        const bad = await fetch(`${base}/availability?date=mañana`);
        assert.equal(bad.status, 400);
        const ok = await fetch(`${base}/availability?date=${WEDNESDAY}`);
        const json = await ok.json() as { status: string; data: { slots: unknown[] } };
        assert.equal(json.status, 'success');
        assert.equal(json.data.slots.length, 20);
    });

    it('solicitud: rechaza bots (campo trampa), crea con 201 y limita a 5 por hora por IP', async () => {
        assert.equal((await post({ ...ana, date: WEDNESDAY, time: '09:00', website: 'http://spam.test' })).status, 400);
        const created = await post({ ...ana, date: WEDNESDAY, time: '09:00', reason: 'Revisión' });
        assert.equal(created.status, 201);
        for (let i = 0; i < 3; i++) await post({ ...ana, date: WEDNESDAY, time: '09:30' });
        const limited = await post({ ...ana, date: WEDNESDAY, time: '10:00' });
        assert.equal(limited.status, 429);
        assert.equal((await limited.json() as { code: string }).code, 'TOO_MANY_ATTEMPTS');
    });
});
