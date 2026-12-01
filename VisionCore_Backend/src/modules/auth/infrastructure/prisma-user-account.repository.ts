import type { PrismaClient, User } from '@prisma/client';
import type { UserAccount } from '../domain/user-account';
import type { UserAccountRepository } from '../domain/user-account.repository';

const toAccount = (row: User): UserAccount => ({
    id: row.id,
    email: row.email,
    name: row.name,
    role: row.role,
    active: row.active,
    passwordHash: row.password,
});

export class PrismaUserAccountRepository implements UserAccountRepository {
    constructor(private readonly prisma: PrismaClient) {}

    async findByEmail(email: string): Promise<UserAccount | null> {
        const row = await this.prisma.user.findUnique({ where: { email } });
        return row ? toAccount(row) : null;
    }

    async findById(id: string): Promise<UserAccount | null> {
        const row = await this.prisma.user.findUnique({ where: { id } });
        return row ? toAccount(row) : null;
    }
}
