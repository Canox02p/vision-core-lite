import type { PrismaClient } from '@prisma/client';
import type { Consultation } from '../domain/consultation';
import type { ConsultationRepository } from '../domain/consultation.repository';

export class PrismaConsultationRepository implements ConsultationRepository {
    constructor(private readonly prisma: PrismaClient) {}

    async save(c: Consultation): Promise<void> {
        const r = c.rightEye.toPrimitives();
        const l = c.leftEye.toPrimitives();
        await this.prisma.consultation.create({
            data: {
                id: c.id,
                patientId: c.patientId,
                doctorId: c.doctorId,
                date: c.date,
                rightSphere: r.sphere, rightCylinder: r.cylinder, rightAxis: r.axis, rightVisualAcuity: r.visualAcuity,
                leftSphere: l.sphere, leftCylinder: l.cylinder, leftAxis: l.axis, leftVisualAcuity: l.visualAcuity,
                addition: c.addition,
                pupillaryDistance: c.pupillaryDistance,
                diagnosis: c.diagnosis,
                notes: c.notes,
                nextVisit: c.nextVisit,
            },
        });
    }
}
