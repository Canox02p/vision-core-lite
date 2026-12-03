import type { PrismaClient } from '@prisma/client';
import type { IntercomAppointmentLookup, RealtimeUserDirectory } from '../application/ports';
import type { IntercomAppointment } from '../domain/protocol';

export class PrismaRealtimeUserDirectory implements RealtimeUserDirectory {
    constructor(private readonly prisma: PrismaClient) {}

    find(userId: string) {
        return this.prisma.user.findUnique({ where: { id: userId }, select: { name: true, role: true, active: true } });
    }
}

/** En el Lite la sala no filtra (una sola clínica); multi-clínica filtraría por ella. */
export class PrismaIntercomAppointmentLookup implements IntercomAppointmentLookup {
    constructor(private readonly prisma: PrismaClient) {}

    async find(appointmentId: string): Promise<(IntercomAppointment & { status: string }) | null> {
        const row = await this.prisma.appointment.findUnique({
            where: { id: appointmentId },
            select: {
                id: true, startsAt: true, status: true,
                patient: { select: { id: true, name: true } },
                practitioner: { select: { id: true, name: true } },
            },
        });
        return row ? { id: row.id, startsAt: row.startsAt.toISOString(), status: row.status, patient: row.patient, practitioner: row.practitioner } : null;
    }
}
