import type { DayHours } from '../domain/business-hours';
import type { ClinicSettings } from '../domain/clinic-settings';

export interface ClinicSettingsView {
    name: string;
    timezone: string;
    defaultAppointmentMinutes: number;
    /** 0 = domingo … 6 = sábado */
    businessHours: Array<DayHours | null>;
    updatedAt: string | null;
}

export const toSettingsView = (s: ClinicSettings): ClinicSettingsView => ({
    name: s.name,
    timezone: s.timezone,
    defaultAppointmentMinutes: s.defaultAppointmentMinutes,
    businessHours: s.businessHours.toPrimitives(),
    updatedAt: s.updatedAt ? s.updatedAt.toISOString() : null,
});
