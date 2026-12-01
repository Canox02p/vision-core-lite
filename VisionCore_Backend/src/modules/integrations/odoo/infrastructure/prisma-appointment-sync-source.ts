import type { PrismaClient } from '@prisma/client';
import type { AppointmentSyncSource } from '../application/ports/appointment-sync-source';

export class PrismaAppointmentSyncSource implements AppointmentSyncSource {
    constructor(private readonly prisma: PrismaClient) {}

    getPatient(patientId: string) {
        return this.prisma.patient.findUnique({
            where: { id: patientId },
            select: { id: true, name: true, phone: true, email: true },
        });
    }

    async getPractitionerName(userId: string): Promise<string | null> {
        const user = await this.prisma.user.findUnique({ where: { id: userId }, select: { name: true } });
        return user?.name ?? null;
    }
}
