/** Reglas de la clínica que necesita la agenda pública para calcular horarios libres. */
export interface BookingRules {
    timezone: string;
    /** Duración de cada cita que se pide desde la página pública. */
    defaultAppointmentMinutes: number;
    /** 0 = domingo … 6 = sábado; null = cerrado ese día. Horas "HH:MM" locales. */
    weeklyHours: ReadonlyArray<{ open: string; close: string } | null>;
}

/** Lo provee la configuración de la clínica (su `ClinicCalendar` cumple esta forma). */
export interface BookingCalendar {
    snapshot(): Promise<BookingRules>;
}
