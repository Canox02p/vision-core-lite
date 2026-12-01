import type { PrismaClient } from '@prisma/client';
import type { ConsultationPatientLookup } from '../application/ports/consultation-patient-lookup';

export class PrismaConsultationPatientLookup implements ConsultationPatientLookup {
    constructor(private readonly prisma: PrismaClient) {}

    findActive(patientId: string): Promise<{ id: string; name: string } | null> {
        return this.prisma.patient.findFirst({ where: { id: patientId, archivedAt: null }, select: { id: true, name: true } });
    }
}
