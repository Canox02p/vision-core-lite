import type { Role } from '../../../shared/domain/role';

/** Cuenta de acceso del personal de la clínica. */
export interface UserAccount {
    id: string;
    email: string;
    name: string;
    role: Role;
    active: boolean;
    passwordHash: string;
}
