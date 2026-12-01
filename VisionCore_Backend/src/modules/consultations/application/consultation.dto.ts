import type { EyeMeasurementProps } from '../domain/eye-measurement';

export interface ConsultationView {
    id: string;
    date: string;
    patient: { id: string; name: string };
    doctor: { id: string; name: string } | null;
    rightEye: EyeMeasurementProps;
    leftEye: EyeMeasurementProps;
    addition: number | null;
    pupillaryDistance: string | null;
    diagnosis: string | null;
    notes: string | null;
    nextVisit: string | null;
}
