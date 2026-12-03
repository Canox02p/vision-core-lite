import { ValidationError } from '../../../shared/domain/errors';
import { isValidTimeZone } from '../../../shared/domain/zoned-time';
import { BusinessHours, type WeeklyHours } from './business-hours';

export interface ClinicSettingsProps {
    name: string;
    timezone: string;
    defaultAppointmentMinutes: number;
    businessHours: BusinessHours;
    updatedAt: Date | null;
}

export interface ClinicSettingsChanges {
    name?: string | undefined;
    timezone?: string | undefined;
    defaultAppointmentMinutes?: number | undefined;
    businessHours?: WeeklyHours | undefined;
}

const validName = (name: string): string => {
    const t = name.trim();
    if (t.length < 2 || t.length > 80) throw new ValidationError('El nombre de la clínica debe tener entre 2 y 80 caracteres', 'CLINIC_NAME_INVALID');
    return t;
};

const validTimezone = (tz: string): string => {
    if (!isValidTimeZone(tz)) throw new ValidationError('La zona horaria no es válida', 'CLINIC_TIMEZONE_INVALID');
    return tz;
};

const validDuration = (m: number): number => {
    if (!Number.isInteger(m) || m < 5 || m > 240 || m % 5 !== 0) {
        throw new ValidationError('La duración por defecto debe ser de 5 a 240 minutos, en múltiplos de 5', 'CLINIC_DURATION_INVALID');
    }
    return m;
};

/** Configuración de la (única) clínica. */
export class ClinicSettings {
    private constructor(private props: ClinicSettingsProps) {}

    static create(input: { name: string; timezone: string; defaultAppointmentMinutes?: number; businessHours?: WeeklyHours }): ClinicSettings {
        return new ClinicSettings({
            name: validName(input.name),
            timezone: validTimezone(input.timezone),
            defaultAppointmentMinutes: validDuration(input.defaultAppointmentMinutes ?? 30),
            businessHours: input.businessHours ? BusinessHours.create(input.businessHours) : BusinessHours.standard(),
            updatedAt: null,
        });
    }

    static restore(props: ClinicSettingsProps): ClinicSettings {
        return new ClinicSettings({ ...props });
    }

    get name(): string { return this.props.name; }
    get timezone(): string { return this.props.timezone; }
    get defaultAppointmentMinutes(): number { return this.props.defaultAppointmentMinutes; }
    get businessHours(): BusinessHours { return this.props.businessHours; }
    get updatedAt(): Date | null { return this.props.updatedAt; }

    update(changes: ClinicSettingsChanges, now: Date): void {
        this.props = {
            ...this.props,
            ...(changes.name !== undefined && { name: validName(changes.name) }),
            ...(changes.timezone !== undefined && { timezone: validTimezone(changes.timezone) }),
            ...(changes.defaultAppointmentMinutes !== undefined && { defaultAppointmentMinutes: validDuration(changes.defaultAppointmentMinutes) }),
            ...(changes.businessHours !== undefined && { businessHours: BusinessHours.create(changes.businessHours) }),
            updatedAt: now,
        };
    }
}
