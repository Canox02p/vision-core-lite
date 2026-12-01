import { ValidationError } from '../../../shared/domain/errors';

export interface EyeMeasurementProps {
    sphere: number;
    cylinder: number;
    axis: number;
    visualAcuity: string | null;
}

const QUARTER = 0.25;
const isQuarterStep = (v: number) => Math.abs(v / QUARTER - Math.round(v / QUARTER)) < 1e-9;

const diopters = (value: number, min: number, max: number, label: string, eye: string): number => {
    if (!Number.isFinite(value) || value < min || value > max) {
        throw new ValidationError(`${label} del ${eye} debe estar entre ${min} y ${max}`, 'CONSULTATION_OUT_OF_RANGE', { field: label });
    }
    if (!isQuarterStep(value)) {
        throw new ValidationError(`${label} del ${eye} debe ir en pasos de 0.25`, 'CONSULTATION_INVALID_STEP', { field: label });
    }
    return value;
};

/** Value object: graduación de un ojo. Inmutable y siempre válido. */
export class EyeMeasurement {
    private constructor(private readonly props: EyeMeasurementProps) {}

    static create(input: EyeMeasurementProps, eye: 'ojo derecho' | 'ojo izquierdo'): EyeMeasurement {
        if (!Number.isInteger(input.axis) || input.axis < 0 || input.axis > 180) {
            throw new ValidationError(`El eje del ${eye} debe ser un entero entre 0 y 180`, 'CONSULTATION_OUT_OF_RANGE', { field: 'eje' });
        }
        const va = input.visualAcuity?.trim() || null;
        if (va && va.length > 20) {
            throw new ValidationError(`La agudeza visual del ${eye} es demasiado larga`, 'CONSULTATION_TEXT_TOO_LONG');
        }
        return new EyeMeasurement({
            sphere: diopters(input.sphere, -30, 30, 'La esfera', eye),
            cylinder: diopters(input.cylinder, -15, 15, 'El cilindro', eye),
            axis: input.axis,
            visualAcuity: va,
        });
    }

    static restore(props: EyeMeasurementProps): EyeMeasurement {
        return new EyeMeasurement({ ...props });
    }

    toPrimitives(): EyeMeasurementProps {
        return { ...this.props };
    }
}
