import type { Role } from '../../../../shared/domain/role';

export interface PractitionerSummary {
    id: string;
    name: string;
    role: Role;
    active: boolean;
}

export interface PractitionerDirectory {
    findById(userId: string): Promise<PractitionerSummary | null>;
    /** Personal ACTIVO con perfil clínico (optometrista o admin), por nombre. */
    listEligible(): Promise<PractitionerSummary[]>;
}
