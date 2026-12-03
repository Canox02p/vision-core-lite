export interface DayHours {
  open: string;
  close: string;
}

export interface ClinicSettings {
  name: string;
  timezone: string;
  defaultAppointmentMinutes: number;
  /** 0 = domingo … 6 = sábado; null = cerrado. */
  businessHours: Array<DayHours | null>;
  updatedAt: string | null;
}

export type ClinicSettingsInput = Omit<ClinicSettings, 'updatedAt'>;

export interface ClinicSettingsRepository {
  get(): Promise<ClinicSettings>;
  update(input: Partial<ClinicSettingsInput>): Promise<ClinicSettings>;
}

/** Orden de la semana en pantalla (lunes primero) → índice del backend. */
export const WEEK_ORDER: Array<{ index: number; label: string }> = [
  { index: 1, label: 'Lunes' }, { index: 2, label: 'Martes' }, { index: 3, label: 'Miércoles' },
  { index: 4, label: 'Jueves' }, { index: 5, label: 'Viernes' }, { index: 6, label: 'Sábado' }, { index: 0, label: 'Domingo' },
];

export const TIMEZONES = [
  { value: 'America/Mexico_City', label: 'Centro de México (CDMX, Guadalajara, Monterrey)' },
  { value: 'America/Cancun', label: 'Quintana Roo (Cancún)' },
  { value: 'America/Chihuahua', label: 'Chihuahua' },
  { value: 'America/Hermosillo', label: 'Sonora (Hermosillo)' },
  { value: 'America/Mazatlan', label: 'Pacífico (Mazatlán, La Paz)' },
  { value: 'America/Tijuana', label: 'Noroeste (Tijuana)' },
  { value: 'America/Bogota', label: 'Bogotá' },
  { value: 'America/Lima', label: 'Lima' },
  { value: 'America/Santiago', label: 'Santiago de Chile' },
  { value: 'America/Argentina/Buenos_Aires', label: 'Buenos Aires' },
  { value: 'Europe/Madrid', label: 'Madrid' },
];

export const DURATIONS = [15, 20, 30, 45, 60, 90];
