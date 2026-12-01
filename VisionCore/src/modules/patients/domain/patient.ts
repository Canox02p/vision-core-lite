export interface Patient {
  id: string;
  name: string;
  /** AAAA-MM-DD */
  birthDate: string | null;
  age: number | null;
  phone: string | null;
  email: string | null;
  notes: string | null;
  archivedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface PatientInput {
  name: string;
  birthDate: string | null;
  phone: string | null;
  email: string | null;
  notes: string | null;
}

export interface PatientRepository {
  list(search?: string): Promise<Patient[]>;
  get(id: string): Promise<Patient>;
  create(input: PatientInput): Promise<Patient>;
  update(id: string, input: Partial<PatientInput>): Promise<Patient>;
  archive(id: string): Promise<Patient>;
}

/** Formulario → payload: textos vacíos viajan como null. */
export const toPatientInput = (form: Record<keyof PatientInput, string>): PatientInput => ({
  name: form.name.trim(),
  birthDate: form.birthDate || null,
  phone: form.phone.trim() || null,
  email: form.email.trim() || null,
  notes: form.notes.trim() || null,
});
