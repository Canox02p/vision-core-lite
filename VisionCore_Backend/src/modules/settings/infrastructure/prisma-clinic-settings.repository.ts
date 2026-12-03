import type { Prisma, PrismaClient } from '@prisma/client';
import { BusinessHours, type WeeklyHours } from '../domain/business-hours';
import { ClinicSettings } from '../domain/clinic-settings';
import type { ClinicSettingsRepository } from '../domain/clinic-settings.repository';

const ID = 'default';

export class PrismaClinicSettingsRepository implements ClinicSettingsRepository {
    constructor(private readonly prisma: PrismaClient, private readonly defaults: { name: string; timezone: string }) {}

    async get(): Promise<ClinicSettings> {
        const row = await this.prisma.clinicSettings.findUnique({ where: { id: ID } });
        if (!row) return ClinicSettings.create(this.defaults);
        return ClinicSettings.restore({
            name: row.name,
            timezone: row.timezone,
            defaultAppointmentMinutes: row.defaultAppointmentMinutes,
            businessHours: BusinessHours.create(row.businessHours as unknown as WeeklyHours),
            updatedAt: row.updatedAt,
        });
    }

    async save(s: ClinicSettings): Promise<void> {
        const data = {
            name: s.name,
            timezone: s.timezone,
            defaultAppointmentMinutes: s.defaultAppointmentMinutes,
            businessHours: s.businessHours.toPrimitives() as unknown as Prisma.InputJsonValue,
        };
        await this.prisma.clinicSettings.upsert({ where: { id: ID }, update: data, create: { id: ID, ...data } });
    }
}
