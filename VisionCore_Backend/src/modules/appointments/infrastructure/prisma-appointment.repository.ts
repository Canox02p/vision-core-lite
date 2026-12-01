import type { Appointment as AppointmentRow, Prisma, PrismaClient } from '@prisma/client';
import { Appointment } from '../domain/appointment';
import { TimeSlot } from '../domain/time-slot';
import { ACTIVE_STATUSES } from '../domain/appointment-status';
import type { AppointmentRepository, OverlapCriteria } from '../domain/appointment.repository';

const toDomain = (row: AppointmentRow): Appointment =>
    Appointment.restore({
        id: row.id,
        patientId: row.patientId,
        practitionerId: row.practitionerId,
        slot: TimeSlot.create(row.startsAt, row.endsAt),
        status: row.status,
        reason: row.reason,
        notes: row.notes,
        cancelReason: row.cancelReason,
        cancelledAt: row.cancelledAt,
        createdById: row.createdById,
        createdAt: row.createdAt,
        updatedAt: row.updatedAt,
    });

export class PrismaAppointmentRepository implements AppointmentRepository {
    constructor(private readonly prisma: PrismaClient) {}

    async findById(id: string): Promise<Appointment | null> {
        const row = await this.prisma.appointment.findUnique({ where: { id } });
        return row ? toDomain(row) : null;
    }

    async findOverlapping(criteria: OverlapCriteria): Promise<Appointment[]> {
        const sharedResource: Prisma.AppointmentWhereInput[] = [];
        if (criteria.practitionerId) sharedResource.push({ practitionerId: criteria.practitionerId });
        if (criteria.patientId) sharedResource.push({ patientId: criteria.patientId });
        if (sharedResource.length === 0) return [];

        // Intervalos semiabiertos: [a,b) y [c,d) chocan si a < d y c < b.
        const rows = await this.prisma.appointment.findMany({
            where: {
                status: { in: [...ACTIVE_STATUSES] },
                startsAt: { lt: criteria.end },
                endsAt: { gt: criteria.start },
                ...(criteria.excludeId !== undefined && { id: { not: criteria.excludeId } }),
                OR: sharedResource,
            },
            orderBy: { startsAt: 'asc' },
        });
        return rows.map(toDomain);
    }

    async save(a: Appointment): Promise<void> {
        // updatedAt se toma del agregado (no el automático) para que coincida
        // con el instante de los eventos publicados.
        const data = {
            practitionerId: a.practitionerId,
            startsAt: a.slot.start,
            endsAt: a.slot.end,
            status: a.status,
            reason: a.reason,
            notes: a.notes,
            cancelReason: a.cancelReason,
            cancelledAt: a.cancelledAt,
            updatedAt: a.updatedAt,
        };
        await this.prisma.appointment.upsert({
            where: { id: a.id },
            update: data,
            create: { ...data, id: a.id, patientId: a.patientId, createdById: a.createdById, createdAt: a.createdAt },
        });
    }
}
