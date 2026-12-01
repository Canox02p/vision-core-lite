import { ValidationError } from '../../../shared/domain/errors';
import { EyeMeasurement, type EyeMeasurementProps } from './eye-measurement';

export interface ConsultationProps {
    id: string;
    patientId: string;
    doctorId: string | null;
    date: Date;
    rightEye: EyeMeasurement;
    leftEye: EyeMeasurement;
    addition: number | null;
    pupillaryDistance: string | null;
    diagnosis: string | null;
    notes: string | null;
    nextVisit: Date | null;
}

export interface RecordConsultationProps {
    id: string;
    patientId: string;
    doctorId: string;
    rightEye: EyeMeasurementProps;
    leftEye: EyeMeasurementProps;
    addition?: number | null | undefined;
    pupillaryDistance?: string | null | undefined;
    diagnosis?: string | null | undefined;
    notes?: string | null | undefined;
    nextVisit?: Date | null | undefined;
}

const text = (v: string | null | undefined, max: number, field: string): string | null => {
    const t = v?.trim();
    if (!t) return null;
    if (t.length > max) throw new ValidationError(`El campo "${field}" no puede exceder ${max} caracteres`, 'CONSULTATION_TEXT_TOO_LONG');
    return t;
};

/** Registro clínico inmutable: una consulta no se edita, se registra otra. */
export class Consultation {
    private constructor(private readonly props: ConsultationProps) {}

    static record(input: RecordConsultationProps, now: Date): Consultation {
        const addition = input.addition ?? null;
        if (addition !== null && (!Number.isFinite(addition) || addition < 0 || addition > 5 || Math.round(addition * 4) !== addition * 4)) {
            throw new ValidationError('La adición debe estar entre 0 y 5 en pasos de 0.25', 'CONSULTATION_OUT_OF_RANGE', { field: 'adición' });
        }
        const nextVisit = input.nextVisit ?? null;
        if (nextVisit && nextVisit.getTime() <= now.getTime()) {
            throw new ValidationError('La próxima cita sugerida debe ser una fecha futura', 'CONSULTATION_INVALID_NEXT_VISIT');
        }
        return new Consultation({
            id: input.id,
            patientId: input.patientId,
            doctorId: input.doctorId,
            date: now,
            rightEye: EyeMeasurement.create(input.rightEye, 'ojo derecho'),
            leftEye: EyeMeasurement.create(input.leftEye, 'ojo izquierdo'),
            addition,
            pupillaryDistance: text(input.pupillaryDistance, 20, 'distancia interpupilar'),
            diagnosis: text(input.diagnosis, 2000, 'diagnóstico'),
            notes: text(input.notes, 2000, 'notas'),
            nextVisit,
        });
    }

    static restore(props: ConsultationProps): Consultation {
        return new Consultation({ ...props });
    }

    get id(): string { return this.props.id; }
    get patientId(): string { return this.props.patientId; }
    get doctorId(): string | null { return this.props.doctorId; }
    get date(): Date { return this.props.date; }
    get rightEye(): EyeMeasurement { return this.props.rightEye; }
    get leftEye(): EyeMeasurement { return this.props.leftEye; }
    get addition(): number | null { return this.props.addition; }
    get pupillaryDistance(): string | null { return this.props.pupillaryDistance; }
    get diagnosis(): string | null { return this.props.diagnosis; }
    get notes(): string | null { return this.props.notes; }
    get nextVisit(): Date | null { return this.props.nextVisit; }
}
