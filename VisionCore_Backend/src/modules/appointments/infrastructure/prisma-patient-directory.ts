import type { PrismaClient } from '@prisma/client';
import type { PatientDirectory, PatientSummary } from '../application/ports/patient-directory';

export class PrismaPatientDirectory implements PatientDirectory {
    constructor(private readonly prisma: PrismaClient) {}

    findActiveById(patientId: string): Promise<PatientSummary | null> {
        return this.prisma.patient.findFirst({
            where: { id: patientId, archivedAt: null },
            select: { id: true, name: true, phone: true, email: true },
        });
    }
}
