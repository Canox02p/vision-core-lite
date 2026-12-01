import type { PrismaClient } from '@prisma/client';
import { CLINICAL_ROLES } from '../../../shared/domain/role';
import type { PractitionerDirectory, PractitionerSummary } from '../application/ports/practitioner-directory';

const SELECT = { id: true, name: true, role: true, active: true } as const;

export class PrismaPractitionerDirectory implements PractitionerDirectory {
    constructor(private readonly prisma: PrismaClient) {}

    findById(userId: string): Promise<PractitionerSummary | null> {
        return this.prisma.user.findUnique({ where: { id: userId }, select: SELECT });
    }

    listEligible(): Promise<PractitionerSummary[]> {
        return this.prisma.user.findMany({
            where: { active: true, role: { in: [...CLINICAL_ROLES] } },
            select: SELECT,
            orderBy: { name: 'asc' },
        });
    }
}
