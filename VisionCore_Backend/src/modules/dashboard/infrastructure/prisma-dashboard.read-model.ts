import type { PrismaClient } from '@prisma/client';
import type { DashboardReadModel, UpcomingAppointmentRow } from '../application/ports';

export class PrismaDashboardReadModel implements DashboardReadModel {
    constructor(private readonly prisma: PrismaClient) {}

    appointmentsStartingBetween(from: Date, to: Date) {
        return this.prisma.appointment.findMany({
            where: { startsAt: { gte: from, lt: to } },
            select: { startsAt: true, status: true },
        });
    }

    countNewPatients(from: Date, to: Date): Promise<number> {
        return this.prisma.patient.count({ where: { createdAt: { gte: from, lt: to } } });
    }

    countConsultations(from: Date, to: Date): Promise<number> {
        return this.prisma.consultation.count({ where: { date: { gte: from, lt: to } } });
    }

    upcoming(from: Date, limit: number): Promise<UpcomingAppointmentRow[]> {
        return this.prisma.appointment.findMany({
            where: { startsAt: { gte: from }, status: { in: ['SCHEDULED', 'CONFIRMED'] } },
            select: {
                id: true, startsAt: true, endsAt: true, status: true, reason: true,
                patient: { select: { id: true, name: true } },
                practitioner: { select: { id: true, name: true } },
            },
            orderBy: { startsAt: 'asc' },
            take: limit,
        });
    }
}
