import type { Prisma, PrismaClient } from '@prisma/client';
import type { ConsultationReadModel } from '../application/ports/consultation-read-model';
import type { ConsultationView } from '../application/consultation.dto';

const include = {
    patient: { select: { id: true, name: true } },
    doctor: { select: { id: true, name: true } },
} satisfies Prisma.ConsultationInclude;

type Row = Prisma.ConsultationGetPayload<{ include: typeof include }>;

const toView = (r: Row): ConsultationView => ({
    id: r.id,
    date: r.date.toISOString(),
    patient: r.patient,
    doctor: r.doctor,
    rightEye: { sphere: r.rightSphere, cylinder: r.rightCylinder, axis: r.rightAxis, visualAcuity: r.rightVisualAcuity },
    leftEye: { sphere: r.leftSphere, cylinder: r.leftCylinder, axis: r.leftAxis, visualAcuity: r.leftVisualAcuity },
    addition: r.addition,
    pupillaryDistance: r.pupillaryDistance,
    diagnosis: r.diagnosis,
    notes: r.notes,
    nextVisit: r.nextVisit ? r.nextVisit.toISOString() : null,
});

export class PrismaConsultationReadModel implements ConsultationReadModel {
    constructor(private readonly prisma: PrismaClient) {}

    async getById(id: string): Promise<ConsultationView | null> {
        const row = await this.prisma.consultation.findUnique({ where: { id }, include });
        return row ? toView(row) : null;
    }

    async list({ patientId, limit }: { patientId?: string | undefined; limit: number }): Promise<ConsultationView[]> {
        const rows = await this.prisma.consultation.findMany({
            where: { ...(patientId && { patientId }) },
            include,
            orderBy: { date: 'desc' },
            take: limit,
        });
        return rows.map(toView);
    }
}
