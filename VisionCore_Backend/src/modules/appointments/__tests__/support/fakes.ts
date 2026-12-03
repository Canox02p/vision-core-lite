import assert from 'node:assert/strict';
import type { DomainError } from '../../../../shared/domain/errors';
import type { DomainEvent } from '../../../../shared/domain/domain-event';
import type { RequestContext } from '../../../../shared/application/request-context';
import type { EventBus, EventHandler } from '../../../../shared/application/ports/event-bus';
import type { Role } from '../../../../shared/domain/role';
import { Appointment } from '../../domain/appointment';
import { AppointmentStatus, ACTIVE_STATUSES } from '../../domain/appointment-status';
import { TimeSlot } from '../../domain/time-slot';
import type { AppointmentRepository, OverlapCriteria } from '../../domain/appointment.repository';
import type { AppointmentListQuery, AppointmentReadModel } from '../../application/ports/appointment-read-model';
import type { PatientDirectory, PatientSummary } from '../../application/ports/patient-directory';
import type { PractitionerDirectory, PractitionerSummary } from '../../application/ports/practitioner-directory';
import type { AppointmentView } from '../../application/appointment.dto';
import {
    CancelAppointment, ChangeAppointmentStatus, GetAppointment, ListAppointments, ScheduleAppointment, UpdateAppointment,
} from '../../application/use-cases';

// ── Tiempo ────────────────────────────────────────────────────────────────────
export const NOW = new Date('2026-12-01T15:00:00.000Z');
export const MINUTE = 60_000;
export const plusMinutes = (d: Date, minutes: number): Date => new Date(d.getTime() + minutes * MINUTE);
/** Mañana a las 10:00 CDMX. */
export const TOMORROW_10 = new Date('2026-12-02T16:00:00.000Z');

export const IDS = {
    patientMain: 'a0000000-0000-4000-8000-000000000001',
    patientOther: 'a0000000-0000-4000-8000-000000000002',
    patientArchived: 'a0000000-0000-4000-8000-000000000004',
    optometrist: 'c0000000-0000-4000-8000-000000000001',
    admin: 'c0000000-0000-4000-8000-000000000002',
    receptionist: 'c0000000-0000-4000-8000-000000000003',
    inactive: 'c0000000-0000-4000-8000-000000000005',
} as const;

export const ctxAs = (role: Role, userId: string = IDS.receptionist): RequestContext => ({
    actor: { userId, email: `${role.toLowerCase()}@demo.test`, role },
});

// ── Fábrica de citas existentes ───────────────────────────────────────────────
export interface AppointmentSeed {
    id?: string;
    patientId?: string;
    practitionerId?: string | null;
    startsAt?: Date;
    minutes?: number;
    status?: AppointmentStatus;
    reason?: string | null;
    notes?: string | null;
}

export const makeAppointment = (o: AppointmentSeed = {}): Appointment => {
    const status = o.status ?? AppointmentStatus.SCHEDULED;
    const created = plusMinutes(NOW, -24 * 60);
    return Appointment.restore({
        id: o.id ?? 'appt-existing',
        patientId: o.patientId ?? IDS.patientMain,
        practitionerId: o.practitionerId === undefined ? IDS.optometrist : o.practitionerId,
        slot: TimeSlot.fromDuration(o.startsAt ?? TOMORROW_10, o.minutes ?? 30),
        status,
        reason: o.reason === undefined ? 'Revisión' : o.reason,
        notes: o.notes === undefined ? null : o.notes,
        cancelReason: status === AppointmentStatus.CANCELLED ? 'Cancelada por el paciente' : null,
        cancelledAt: status === AppointmentStatus.CANCELLED ? created : null,
        createdById: IDS.admin,
        createdAt: created,
        updatedAt: created,
    });
};

// ── Fakes de los puertos ──────────────────────────────────────────────────────
export class InMemoryAppointments implements AppointmentRepository, AppointmentReadModel {
    readonly rows = new Map<string, Appointment>();
    readonly saves: string[] = [];

    constructor(private readonly patients: Map<string, PatientSummary>, private readonly practitioners: Map<string, PractitionerSummary>) {}

    add(...list: Appointment[]): void { for (const a of list) this.rows.set(a.id, a); }

    async findById(id: string) { return this.rows.get(id) ?? null; }

    async findOverlapping(c: OverlapCriteria) {
        return [...this.rows.values()].filter(a =>
            ACTIVE_STATUSES.includes(a.status)
            && a.id !== c.excludeId
            && a.slot.start < c.end && c.start < a.slot.end
            && ((c.practitionerId && a.practitionerId === c.practitionerId) || (c.patientId && a.patientId === c.patientId)));
    }

    async save(a: Appointment) { this.saves.push(a.id); this.rows.set(a.id, a); }

    private view(a: Appointment): AppointmentView {
        const p = a.toPrimitives();
        const patient = this.patients.get(a.patientId)!;
        const pr = a.practitionerId ? this.practitioners.get(a.practitionerId) : null;
        return {
            id: p.id, status: p.status, startsAt: p.startsAt, endsAt: p.endsAt, durationMinutes: a.slot.durationMinutes,
            reason: p.reason, notes: p.notes, cancelReason: p.cancelReason, cancelledAt: p.cancelledAt,
            createdById: p.createdById, createdAt: p.createdAt, updatedAt: p.updatedAt,
            patient: { id: patient.id, name: patient.name, phone: patient.phone, email: patient.email },
            practitioner: pr ? { id: pr.id, name: pr.name } : null,
        };
    }

    async getById(id: string) { const a = this.rows.get(id); return a ? this.view(a) : null; }

    async list(q: AppointmentListQuery) {
        return [...this.rows.values()]
            .filter(a => a.slot.start >= q.from && a.slot.start < q.to)
            .filter(a => !q.patientId || a.patientId === q.patientId)
            .map(a => this.view(a));
    }
}

export class SpyEventBus implements EventBus {
    readonly published: DomainEvent[] = [];
    async publish(events: readonly DomainEvent[]) { this.published.push(...events); }
    subscribe<E extends DomainEvent>(_name: E['name'], _handler: EventHandler<E>): void {}
}

const patient = (id: string, name: string): PatientSummary => ({ id, name, phone: null, email: null });
const practitioner = (id: string, name: string, role: Role, active = true): PractitionerSummary => ({ id, name, role, active });

/** Arma todos los casos de uso sobre fakes en memoria con un reloj fijo. */
export const buildHarness = (opts: { closedReason?: (start: Date) => string | null } = {}) => {
    const patients = new Map<string, PatientSummary>([
        [IDS.patientMain, patient(IDS.patientMain, 'Mariana Solís')],
        [IDS.patientOther, patient(IDS.patientOther, 'Joaquín Ferrer')],
    ]);
    const practitioners = new Map<string, PractitionerSummary>([
        [IDS.optometrist, practitioner(IDS.optometrist, 'Dr. Iván', 'OPTOMETRIST')],
        [IDS.admin, practitioner(IDS.admin, 'Laura Admin', 'ADMIN')],
        [IDS.receptionist, practitioner(IDS.receptionist, 'Carla Recepción', 'RECEPTIONIST')],
        [IDS.inactive, practitioner(IDS.inactive, 'Inactivo', 'OPTOMETRIST', false)],
    ]);
    const appointments = new InMemoryAppointments(patients, practitioners);
    const events = new SpyEventBus();
    const patientDir: PatientDirectory = { findActiveById: async id => patients.get(id) ?? null };
    const practitionerDir: PractitionerDirectory = {
        findById: async id => practitioners.get(id) ?? null,
        listEligible: async () => [...practitioners.values()].filter(p => p.active && p.role !== 'RECEPTIONIST'),
    };
    const clock = { now: () => NOW };
    let seq = 0;
    const ids = { next: () => `appt-new-${++seq}` };
    const persist = { appointments, readModel: appointments, events };
    const openingHours = { violation: async (start: Date) => opts.closedReason?.(start) ?? null };
    return {
        appointments, events,
        schedule: new ScheduleAppointment({ ...persist, patients: patientDir, practitioners: practitionerDir, openingHours, clock, ids }),
        update: new UpdateAppointment({ ...persist, practitioners: practitionerDir, openingHours, clock }),
        changeStatus: new ChangeAppointmentStatus({ ...persist, clock }),
        cancel: new CancelAppointment({ ...persist, clock }),
        get: new GetAppointment({ readModel: appointments }),
        list: new ListAppointments({ readModel: appointments, clock }),
    };
};

// ── Aserciones ────────────────────────────────────────────────────────────────
type DomainErrorClass = abstract new (...args: never[]) => DomainError;

const matches = (err: unknown, type: DomainErrorClass, code: string): boolean => {
    assert.ok(err instanceof type, `se esperaba ${type.name} y llegó ${(err as Error)?.constructor?.name}: ${(err as Error)?.message}`);
    assert.equal((err as DomainError).code, code);
    return true;
};

export const throwsWith = (fn: () => unknown, type: DomainErrorClass, code: string): void =>
    assert.throws(fn, err => matches(err, type, code));

export const rejectsWith = (p: Promise<unknown>, type: DomainErrorClass, code: string): Promise<void> =>
    assert.rejects(p, err => matches(err, type, code));
