import type { DayHours } from '../domain/business-hours';
import type { ClinicSettingsRepository } from '../domain/clinic-settings.repository';

/** Foto de la configuración que necesita la agenda pública (horarios libres). */
export interface ClinicSnapshot {
    name: string;
    timezone: string;
    defaultAppointmentMinutes: number;
    /** 0 = domingo … 6 = sábado; null = cerrado. */
    weeklyHours: Array<DayHours | null>;
}

/**
 * Fachada que otros módulos usan a través de SUS propios puertos (la agenda
 * define `OpeningHours` y `BookingCalendar`, el panel `ClinicTimezone`…).
 * TypeScript compara por forma, así que este objeto los
 * satisface sin que ningún módulo importe a otro.
 */
export class ClinicCalendar {
    constructor(private readonly settings: ClinicSettingsRepository) {}

    async timezone(): Promise<string> {
        return (await this.settings.get()).timezone;
    }

    async snapshot(): Promise<ClinicSnapshot> {
        const s = await this.settings.get();
        return {
            name: s.name,
            timezone: s.timezone,
            defaultAppointmentMinutes: s.defaultAppointmentMinutes,
            weeklyHours: s.businessHours.toPrimitives(),
        };
    }

    async violation(start: Date, end: Date): Promise<string | null> {
        const s = await this.settings.get();
        return s.businessHours.violation(start, end, s.timezone);
    }
}
