import { Prisma, type PrismaClient } from '@prisma/client';
import type { DueFollowUpRow, FollowUpReadModel } from '../application/ports';

/** Última consulta de cada paciente activo, con revisión sugerida y sin cita futura. */
const dueSql = (until: Date, now: Date) => Prisma.sql`
    WITH latest AS (
        SELECT DISTINCT ON (c."patientId") c."patientId", c."date" AS "lastConsultationAt", c."nextVisit"
        FROM "Consultation" c
        ORDER BY c."patientId", c."date" DESC
    )
    SELECT p."id", p."name", p."phone", p."email", l."lastConsultationAt", l."nextVisit"
    FROM latest l
    JOIN "Patient" p ON p."id" = l."patientId"
    WHERE p."archivedAt" IS NULL
      AND l."nextVisit" IS NOT NULL
      AND l."nextVisit" < ${until}
      AND NOT EXISTS (
          SELECT 1 FROM "Appointment" a
          WHERE a."patientId" = l."patientId"
            AND a."status" IN ('SCHEDULED', 'CONFIRMED')
            AND a."startsAt" >= ${now}
      )`;

interface Row {
    id: string;
    name: string;
    phone: string | null;
    email: string | null;
    lastConsultationAt: Date;
    nextVisit: Date;
}

export class PrismaFollowUpReadModel implements FollowUpReadModel {
    constructor(private readonly prisma: PrismaClient) {}

    async listDue({ until, now, limit }: { until: Date; now: Date; limit: number }): Promise<DueFollowUpRow[]> {
        const rows = await this.prisma.$queryRaw<Row[]>`${dueSql(until, now)} ORDER BY l."nextVisit" ASC LIMIT ${limit}`;
        return rows.map(r => ({
            patient: { id: r.id, name: r.name, phone: r.phone, email: r.email },
            lastConsultationAt: r.lastConsultationAt,
            nextVisit: r.nextVisit,
        }));
    }

    async countDue({ until, now }: { until: Date; now: Date }): Promise<number> {
        const [row] = await this.prisma.$queryRaw<Array<{ total: bigint }>>`SELECT COUNT(*) AS total FROM (${dueSql(until, now)}) q`;
        return Number(row?.total ?? 0);
    }
}
