import type { Prisma, PrismaClient } from '@prisma/client';
import type { AppointmentListQuery, AppointmentReadModel } from '../application/ports/appointment-read-model';
import type { AppointmentView } from '../application/appointment.dto';

const MINUTE_MS = 60_000;

const VIEW_INCLUDE = {
    patient: { select: { id: true, name: true, phone: true, email: true } },
    practitioner: { select: { id: true, name: true } },
} satisfies Prisma.AppointmentInclude;

type Row = Prisma.AppointmentGetPayload<{ include: typeof VIEW_INCLUDE }>;

const toView = (row: Row): AppointmentView => ({
    id: row.id,
    status: row.status,
    startsAt: row.startsAt.toISOString(),
    endsAt: row.endsAt.toISOString(),
    durationMinutes: Math.round((row.endsAt.getTime() - row.startsAt.getTime()) / MINUTE_MS),
    reason: row.reason,
    notes: row.notes,
    cancelReason: row.cancelReason,
    cancelledAt: row.cancelledAt ? row.cancelledAt.toISOString() : null,
    createdById: row.createdById,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
    patient: row.patient,
    practitioner: row.practitioner,
});

export class PrismaAppointmentReadModel implements AppointmentReadModel {
    constructor(private readonly prisma: PrismaClient) {}

    async getById(id: string): Promise<AppointmentView | null> {
        const row = await this.prisma.appointment.findUnique({ where: { id }, include: VIEW_INCLUDE });
        return row ? toView(row) : null;
    }

    async list(query: AppointmentListQuery): Promise<AppointmentView[]> {
        const rows = await this.prisma.appointment.findMany({
            where: {
                startsAt: { gte: query.from, lt: query.to },
                ...(query.practitionerId !== undefined && { practitionerId: query.practitionerId }),
                ...(query.patientId !== undefined && { patientId: query.patientId }),
                ...(query.statuses !== undefined && query.statuses.length > 0 && { status: { in: [...query.statuses] } }),
            },
            include: VIEW_INCLUDE,
            orderBy: [{ startsAt: 'asc' }, { id: 'asc' }],
            take: query.limit,
        });
        return rows.map(toView);
    }
}
