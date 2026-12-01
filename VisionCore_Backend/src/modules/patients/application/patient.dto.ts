import type { Patient } from '../domain/patient';

export interface PatientView {
    id: string;
    name: string;
    /** YYYY-MM-DD */
    birthDate: string | null;
    age: number | null;
    phone: string | null;
    email: string | null;
    notes: string | null;
    archivedAt: string | null;
    createdAt: string;
    updatedAt: string;
}

export const toPatientView = (p: Patient, now: Date): PatientView => ({
    id: p.id,
    name: p.name,
    birthDate: p.birthDate ? p.birthDate.toISOString().slice(0, 10) : null,
    age: p.ageAt(now),
    phone: p.phone,
    email: p.email,
    notes: p.notes,
    archivedAt: p.archivedAt ? p.archivedAt.toISOString() : null,
    createdAt: p.createdAt.toISOString(),
    updatedAt: p.updatedAt.toISOString(),
});
