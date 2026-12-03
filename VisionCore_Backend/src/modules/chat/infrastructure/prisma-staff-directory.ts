import type { PrismaClient } from '@prisma/client';
import type { StaffDirectory } from '../application/ports';

export class PrismaStaffDirectory implements StaffDirectory {
    constructor(private readonly prisma: PrismaClient) {}

    find(userId: string) {
        return this.prisma.user.findUnique({ where: { id: userId }, select: { name: true, role: true, active: true } });
    }
}
