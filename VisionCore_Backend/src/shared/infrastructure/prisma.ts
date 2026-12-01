import { PrismaClient } from '@prisma/client';
import { PrismaPg } from '@prisma/adapter-pg';

export const createPrismaClient = (databaseUrl: string): PrismaClient =>
    new PrismaClient({ adapter: new PrismaPg({ connectionString: databaseUrl }) });
