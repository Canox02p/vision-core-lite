import { BusinessRuleError, ConflictError, ValidationError } from '../../../../shared/domain/errors';
import type { UseCase } from '../../../../shared/application/use-case';
import type { Clock } from '../../../../shared/application/ports/clock';
import type { IdGenerator } from '../../../../shared/application/ports/id-generator';
import { SerialQueue } from '../../../../shared/application/serial-queue';
import { Appointment } from '../../domain/appointment';
import { ACTIVE_STATUSES, type AppointmentStatus } from '../../domain/appointment-status';
import { BookingContact } from '../../domain/booking-contact';
import { TimeSlot } from '../../domain/time-slot';
import { addZonedDays, zonedTimeToUtc } from '../../../../shared/domain/zoned-time';
import type { AppointmentReadModel } from '../ports/appointment-read-model';
import type { BookingCalendar } from '../ports/booking-calendar';
import type { OpeningHours } from '../ports/opening-hours';
import type { PatientRegistry } from '../ports/patient-registry';
import type { PractitionerDirectory } from '../ports/practitioner-directory';
import { assertBookableDate, computeAvailability, parseDateKey, type CalendarDate, type DayAvailability } from '../availability';
import { assertNoOverlap, assertWithinOpeningHours } from '../policies';
import { persistAndReport, type PersistDeps } from './shared';

const DAY_MS = 86_400_000;
/** Citas activas a futuro que puede acumular una persona por la página pública. */
export const MAX_PENDING_PUBLIC_REQUESTS = 3;

interface AvailabilityDeps {
    calendar: BookingCalendar;
    readModel: AppointmentReadModel;
    practitioners: PractitionerDirectory;
    clock: Clock;
}

const availabilityFor = async (deps: AvailabilityDeps, date: CalendarDate): Promise<DayAvailability> => {
    const rules = await deps.calendar.snapshot();
    const now = deps.clock.now();
    assertBookableDate(date, now, rules.timezone);
    const dayStart = zonedTimeToUtc(date.year, date.month, date.day, 0, 0, rules.timezone);
    const dayEnd = addZonedDays(dayStart, 1, rules.timezone);
    const [appointments, practitioners] = await Promise.all([
        deps.readModel.list({ from: dayStart, to: dayEnd, statuses: ACTIVE_STATUSES, limit: 500 }),
        deps.practitioners.listEligible(),
    ]);
    return computeAvailability({
        date, rules, now,
        busy: appointments.map(a => ({ start: new Date(a.startsAt), end: new Date(a.endsAt), practitionerId: a.practitioner?.id ?? null })),
        practitionerIds: practitioners.map(p => p.id),
    });
};

// ── Horarios libres ──────────────────────────────────────────────────────────

/** Vista pública: solo horas, sin decir quién atiende ni qué otras citas hay. */
export interface PublicAvailabilityView {
    date: string;
    timezone: string;
    open: boolean;
    hours: { open: string; close: string } | null;
    durationMinutes: number;
    slots: Array<{ time: string; startsAt: string }>;
}

export class GetPublicAvailability implements UseCase<{ date: string }, PublicAvailabilityView> {
    constructor(private readonly deps: AvailabilityDeps) {}

    async execute({ date }: { date: string }): Promise<PublicAvailabilityView> {
        const day = await availabilityFor(this.deps, parseDateKey(date));
        return {
            date: day.date, timezone: day.timezone, open: day.open, hours: day.hours, durationMinutes: day.durationMinutes,
            slots: day.slots.map(s => ({ time: s.time, startsAt: s.startsAt.toISOString() })),
        };
    }
}

// ── Solicitud de cita ────────────────────────────────────────────────────────

export interface RequestPublicAppointmentInput {
    name: string;
    phone: string;
    email?: string | null | undefined;
    /** AAAA-MM-DD y HH:MM en la hora local de la clínica (uno de los horarios libres). */
    date: string;
    time: string;
    reason?: string | null | undefined;
}

/** Lo que recibe quien pidió la cita: solo lo que él mismo envió, nada del expediente. */
export interface PublicAppointmentConfirmation {
    /** Folio corto para que el cliente lo mencione si llama. */
    reference: string;
    date: string;
    time: string;
    startsAt: string;
    endsAt: string;
    durationMinutes: number;
    status: AppointmentStatus;
}

export interface RequestPublicAppointmentDeps extends AvailabilityDeps, PersistDeps {
    patients: PatientRegistry;
    openingHours: OpeningHours;
    ids: IdGenerator;
}

/**
 * Un visitante (sin cuenta) pide una cita en un horario libre. La cita queda
 * AGENDADA (pendiente de confirmar por recepción), con un profesional libre
 * asignado, y se publica `appointment.scheduled`: la agenda del personal se
 * actualiza en tiempo real como con cualquier otra cita.
 *
 * Asociación con el paciente: ver `PatientRegistry` (mismo teléfono y mismo
 * nombre → su expediente; si no, uno nuevo marcado para revisión). La
 * respuesta es idéntica en ambos casos, así no revela si alguien es paciente.
 */
export class RequestPublicAppointment implements UseCase<RequestPublicAppointmentInput, PublicAppointmentConfirmation> {
    /** Dos solicitudes no pueden ganar a la vez el último lugar de un horario. */
    private readonly queue = new SerialQueue();

    constructor(private readonly deps: RequestPublicAppointmentDeps) {}

    async execute(input: RequestPublicAppointmentInput): Promise<PublicAppointmentConfirmation> {
        const contact = BookingContact.create(input);
        const date = parseDateKey(input.date);
        if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(input.time)) {
            throw new ValidationError('La hora debe tener el formato HH:MM', 'BOOKING_TIME_INVALID');
        }
        return this.queue.run(() => this.book(contact, date, input));
    }

    private async book(contact: BookingContact, date: CalendarDate, input: RequestPublicAppointmentInput): Promise<PublicAppointmentConfirmation> {
        const day = await availabilityFor(this.deps, date);
        if (!day.open) throw new BusinessRuleError('La clínica no abre ese día. Elige otra fecha.', 'BOOKING_CLINIC_CLOSED');
        const free = day.slots.find(s => s.time === input.time);
        if (!free) throw new ConflictError('Ese horario ya no está disponible. Elige otro.', 'BOOKING_SLOT_UNAVAILABLE');

        const slot = TimeSlot.create(free.startsAt, free.endsAt);
        await assertWithinOpeningHours(this.deps.openingHours, slot);

        const { patientId } = await this.deps.patients.findOrRegister({
            name: contact.name, phone: contact.phone, email: contact.email, channel: 'la página web',
        });

        const now = this.deps.clock.now();
        const pending = await this.deps.readModel.list({
            from: now, to: new Date(now.getTime() + 120 * DAY_MS), patientId, statuses: ACTIVE_STATUSES, limit: MAX_PENDING_PUBLIC_REQUESTS,
        });
        if (pending.length >= MAX_PENDING_PUBLIC_REQUESTS) {
            throw new BusinessRuleError('Ya tienes varias citas pendientes. Para pedir otra, escríbenos por chat o llámanos.', 'BOOKING_LIMIT_REACHED');
        }

        const conflicts = await this.deps.appointments.findOverlapping({ start: slot.start, end: slot.end, practitionerId: free.practitionerId, patientId });
        assertNoOverlap(conflicts, free.practitionerId, patientId);

        const notes = [
            'Solicitada desde la página web: pendiente de confirmar con el paciente.',
            `Teléfono: ${contact.phone}.`,
            contact.email ? `Correo: ${contact.email}.` : null,
        ].filter(Boolean).join(' ');

        const appointment = Appointment.schedule({
            id: this.deps.ids.next(),
            patientId,
            practitionerId: free.practitionerId,
            slot,
            reason: input.reason?.trim() || 'Cita solicitada en línea',
            notes,
            // Sin usuario: el evento llega al personal como "cita solicitada desde la web".
            createdById: null,
        }, now);
        const view = await persistAndReport(this.deps, appointment);

        return {
            reference: view.id.replace(/-/g, '').slice(0, 8).toUpperCase(),
            date: day.date,
            time: free.time,
            startsAt: view.startsAt,
            endsAt: view.endsAt,
            durationMinutes: view.durationMinutes,
            status: view.status,
        };
    }
}
