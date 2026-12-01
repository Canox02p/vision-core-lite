import type { Patient as PatientRow, Prisma, PrismaClient } from '@prisma/client';
import { Patient } from '../domain/patient';
import type { PatientListCriteria, PatientRepository } from '../domain/patient.repository';

const toDomain = (row: PatientRow): Patient => Patient.restore({
    id: row.id,
    name: row.name,
    birthDate: row.birthDate,
    phone: row.phone,
    email: row.email,
    notes: row.notes,
    archivedAt: row.archivedAt,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
});

export class PrismaPatientRepository implements PatientRepository {
    constructor(private readonly prisma: PrismaClient) {}

    async findById(id: string): Promise<Patient | null> {
        const row = await this.prisma.patient.findUnique({ where: { id } });
        return row ? toDomain(row) : null;
    }

    async list({ search, includeArchived, limit }: PatientListCriteria): Promise<Patient[]> {
        const where: Prisma.PatientWhereInput = {
            ...(!includeArchived && { archivedAt: null }),
            ...(search && {
                OR: [
                    { name: { contains: search, mode: 'insensitive' } },
                    { phone: { contains: search } },
                    { email: { contains: search, mode: 'insensitive' } },
                ],
            }),
        };
        const rows = await this.prisma.patient.findMany({ where, orderBy: { name: 'asc' }, take: limit });
        return rows.map(toDomain);
    }

    async save(p: Patient): Promise<void> {
        const data = {
            name: p.name,
            birthDate: p.birthDate,
            phone: p.phone,
            email: p.email,
            notes: p.notes,
            archivedAt: p.archivedAt,
            updatedAt: p.updatedAt,
        };
        await this.prisma.patient.upsert({
            where: { id: p.id },
            update: data,
            create: { ...data, id: p.id, createdAt: p.createdAt },
        });
    }
}
