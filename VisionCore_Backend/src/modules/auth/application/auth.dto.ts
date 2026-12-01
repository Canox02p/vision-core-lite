import type { Role } from '../../../shared/domain/role';
import type { UserAccount } from '../domain/user-account';

export interface UserView {
    id: string;
    email: string;
    name: string;
    role: Role;
}

export interface SessionView {
    token: string;
    expiresAt: string;
    user: UserView;
}

export const toUserView = (u: UserAccount): UserView => ({ id: u.id, email: u.email, name: u.name, role: u.role });
