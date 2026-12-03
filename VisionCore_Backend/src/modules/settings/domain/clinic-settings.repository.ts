import type { ClinicSettings } from './clinic-settings';

export interface ClinicSettingsRepository {
    /** Siempre devuelve una configuración (los valores por defecto si no hay guardada). */
    get(): Promise<ClinicSettings>;
    save(settings: ClinicSettings): Promise<void>;
}
