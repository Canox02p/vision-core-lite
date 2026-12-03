import type { ClinicSettingsRepository } from '../domain/clinic-settings.repository';

/**
 * Fachada que otros módulos usan a través de SUS propios puertos (la agenda
 * define `OpeningHours`, el panel `ClinicTimezone`…). TypeScript compara por
 * forma, así que este objeto los satisface sin que ningún módulo importe a otro.
 */
export class ClinicCalendar {
    constructor(private readonly settings: ClinicSettingsRepository) {}

    async timezone(): Promise<string> {
        return (await this.settings.get()).timezone;
    }

    async violation(start: Date, end: Date): Promise<string | null> {
        const s = await this.settings.get();
        return s.businessHours.violation(start, end, s.timezone);
    }
}
