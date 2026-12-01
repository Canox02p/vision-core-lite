import { BusinessRuleError, ValidationError } from '../../../shared/domain/errors';

export interface PatientProps {
    id: string;
    name: string;
    birthDate: Date | null;
    phone: string | null;
    email: string | null;
    notes: string | null;
    archivedAt: Date | null;
    createdAt: Date;
    updatedAt: Date;
}

export interface PatientDetails {
    name?: string | undefined;
    birthDate?: Date | null | undefined;
    phone?: string | null | undefined;
    email?: string | null | undefined;
    notes?: string | null | undefined;
}

const MIN_BIRTH_YEAR = 1900;

const text = (value: string | null | undefined, max: number, field: string): string | null => {
    if (value === undefined || value === null) return null;
    const trimmed = value.trim();
    if (trimmed.length === 0) return null;
    if (trimmed.length > max) {
        throw new ValidationError(`El campo "${field}" no puede exceder ${max} caracteres`, 'PATIENT_TEXT_TOO_LONG', { field });
    }
    return trimmed;
};

const validName = (name: string): string => {
    const trimmed = name.trim().replace(/\s+/g, ' ');
    if (trimmed.length < 2) throw new ValidationError('El nombre del paciente es obligatorio', 'PATIENT_NAME_REQUIRED');
    if (trimmed.length > 120) throw new ValidationError('El nombre no puede exceder 120 caracteres', 'PATIENT_TEXT_TOO_LONG');
    return trimmed;
};

const validBirthDate = (date: Date | null | undefined, now: Date): Date | null => {
    if (date === undefined || date === null) return null;
    if (Number.isNaN(date.getTime())) throw new ValidationError('La fecha de nacimiento no es válida', 'PATIENT_INVALID_BIRTHDATE');
    if (date.getTime() > now.getTime()) {
        throw new ValidationError('La fecha de nacimiento no puede estar en el futuro', 'PATIENT_INVALID_BIRTHDATE');
    }
    if (date.getUTCFullYear() < MIN_BIRTH_YEAR) {
        throw new ValidationError('La fecha de nacimiento no es válida', 'PATIENT_INVALID_BIRTHDATE');
    }
    return date;
};

/**
 * Expediente del paciente. Nunca se borra: se archiva, para conservar su
 * historial de consultas y citas.
 */
export class Patient {
    private constructor(private props: PatientProps) {}

    static register(input: { id: string } & PatientDetails & { name: string }, now: Date): Patient {
        return new Patient({
            id: input.id,
            name: validName(input.name),
            birthDate: validBirthDate(input.birthDate, now),
            phone: text(input.phone, 30, 'teléfono'),
            email: text(input.email, 120, 'correo')?.toLowerCase() ?? null,
            notes: text(input.notes, 2000, 'notas'),
            archivedAt: null,
            createdAt: now,
            updatedAt: now,
        });
    }

    static restore(props: PatientProps): Patient {
        return new Patient({ ...props });
    }

    get id(): string { return this.props.id; }
    get name(): string { return this.props.name; }
    get birthDate(): Date | null { return this.props.birthDate; }
    get phone(): string | null { return this.props.phone; }
    get email(): string | null { return this.props.email; }
    get notes(): string | null { return this.props.notes; }
    get archivedAt(): Date | null { return this.props.archivedAt; }
    get createdAt(): Date { return this.props.createdAt; }
    get updatedAt(): Date { return this.props.updatedAt; }
    get isArchived(): boolean { return this.props.archivedAt !== null; }

    /** Edad cumplida a la fecha indicada (null si no hay fecha de nacimiento). */
    ageAt(now: Date): number | null {
        const b = this.props.birthDate;
        if (!b) return null;
        let age = now.getUTCFullYear() - b.getUTCFullYear();
        const beforeBirthday = now.getUTCMonth() < b.getUTCMonth()
            || (now.getUTCMonth() === b.getUTCMonth() && now.getUTCDate() < b.getUTCDate());
        if (beforeBirthday) age--;
        return age;
    }

    update(changes: PatientDetails, now: Date): void {
        if (this.isArchived) {
            throw new BusinessRuleError('No se puede editar un paciente archivado', 'PATIENT_ARCHIVED');
        }
        this.props = {
            ...this.props,
            ...(changes.name !== undefined && { name: validName(changes.name) }),
            ...(changes.birthDate !== undefined && { birthDate: validBirthDate(changes.birthDate, now) }),
            ...(changes.phone !== undefined && { phone: text(changes.phone, 30, 'teléfono') }),
            ...(changes.email !== undefined && { email: text(changes.email, 120, 'correo')?.toLowerCase() ?? null }),
            ...(changes.notes !== undefined && { notes: text(changes.notes, 2000, 'notas') }),
            updatedAt: now,
        };
    }

    archive(now: Date): void {
        if (this.isArchived) throw new BusinessRuleError('El paciente ya está archivado', 'PATIENT_ARCHIVED');
        this.props = { ...this.props, archivedAt: now, updatedAt: now };
    }
}
