export interface EyeMeasurement {
  sphere: number;
  cylinder: number;
  axis: number;
  visualAcuity: string | null;
}

export interface Consultation {
  id: string;
  date: string;
  patient: { id: string; name: string };
  doctor: { id: string; name: string } | null;
  rightEye: EyeMeasurement;
  leftEye: EyeMeasurement;
  addition: number | null;
  pupillaryDistance: string | null;
  diagnosis: string | null;
  notes: string | null;
  nextVisit: string | null;
}

export interface RecordConsultationInput {
  patientId: string;
  rightEye: EyeMeasurement;
  leftEye: EyeMeasurement;
  addition: number | null;
  pupillaryDistance: string | null;
  diagnosis: string | null;
  notes: string | null;
  /** AAAA-MM-DD */
  nextVisit: string | null;
}

export interface ConsultationRepository {
  list(patientId?: string): Promise<Consultation[]>;
  record(input: RecordConsultationInput): Promise<Consultation>;
  /** Pacientes activos para el selector del formulario. */
  patientOptions(): Promise<Array<{ id: string; name: string }>>;
}

/** +1.25 / -0.50 / 0.00: así se lee una graduación. */
export const formatDiopter = (v: number): string => `${v > 0 ? '+' : v < 0 ? '−' : ''}${Math.abs(v).toFixed(2)}`;

/** Misma regla que el dominio del backend: rango y pasos de 0.25. */
export const quarterStepError = (value: number, min: number, max: number, label: string): string | null => {
  if (!Number.isFinite(value)) return `${label}: escribe un número`;
  if (value < min || value > max) return `${label}: debe estar entre ${min} y ${max}`;
  if (Math.round(value * 4) !== value * 4) return `${label}: usa pasos de 0.25`;
  return null;
};
