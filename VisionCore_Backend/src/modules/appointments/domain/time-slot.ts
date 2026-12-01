import { ValidationError } from '../../../shared/domain/errors';

export const MIN_DURATION_MINUTES = 5;
export const MAX_DURATION_MINUTES = 8 * 60;
export const DEFAULT_DURATION_MINUTES = 30;

const MINUTE_MS = 60_000;

/** Value object inmutable: intervalo [start, end) de una cita. */
export class TimeSlot {
    private constructor(public readonly start: Date, public readonly end: Date) {}

    static create(start: Date, end: Date): TimeSlot {
        if (!(start instanceof Date) || Number.isNaN(start.getTime())) {
            throw new ValidationError('La fecha de inicio de la cita no es válida', 'APPOINTMENT_INVALID_START');
        }
        if (!(end instanceof Date) || Number.isNaN(end.getTime())) {
            throw new ValidationError('La fecha de fin de la cita no es válida', 'APPOINTMENT_INVALID_END');
        }
        if (end.getTime() <= start.getTime()) {
            throw new ValidationError('La cita debe terminar después de iniciar', 'APPOINTMENT_END_BEFORE_START');
        }
        const minutes = (end.getTime() - start.getTime()) / MINUTE_MS;
        if (minutes < MIN_DURATION_MINUTES || minutes > MAX_DURATION_MINUTES) {
            throw new ValidationError(
                `La duración de la cita debe estar entre ${MIN_DURATION_MINUTES} minutos y ${MAX_DURATION_MINUTES / 60} horas`,
                'APPOINTMENT_INVALID_DURATION',
            );
        }
        return new TimeSlot(new Date(start.getTime()), new Date(end.getTime()));
    }

    static fromDuration(start: Date, durationMinutes: number): TimeSlot {
        if (!Number.isFinite(durationMinutes)) {
            throw new ValidationError('La duración de la cita no es válida', 'APPOINTMENT_INVALID_DURATION');
        }
        return TimeSlot.create(start, new Date(start.getTime() + Math.round(durationMinutes) * MINUTE_MS));
    }

    get durationMinutes(): number {
        return Math.round((this.end.getTime() - this.start.getTime()) / MINUTE_MS);
    }

    /** Traslape de intervalos semiabiertos: [a,b) y [c,d) chocan si a<d y c<b. */
    overlaps(other: TimeSlot): boolean {
        return this.start.getTime() < other.end.getTime() && other.start.getTime() < this.end.getTime();
    }

    equals(other: TimeSlot): boolean {
        return this.start.getTime() === other.start.getTime() && this.end.getTime() === other.end.getTime();
    }
}
