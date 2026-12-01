export type Role = 'ADMIN' | 'OPTOMETRIST' | 'RECEPTIONIST';

export interface SessionUser {
  id: string;
  email: string;
  name: string;
  role: Role;
}

export interface Session {
  token: string;
  expiresAt: string;
  user: SessionUser;
}

export interface ClinicInfo {
  name: string;
  odooEnabled: boolean;
}

/** Puerto hacia el backend de autenticación. */
export interface AuthRepository {
  login(email: string, password: string): Promise<Session>;
  me(): Promise<SessionUser>;
  clinic(): Promise<ClinicInfo>;
}

export const ROLE_LABELS: Record<Role, string> = {
  ADMIN: 'Administrador',
  OPTOMETRIST: 'Optometrista',
  RECEPTIONIST: 'Recepción',
};

/** Personal clínico: ve y registra consultas. */
export const isClinical = (role: Role | undefined): boolean => role === 'ADMIN' || role === 'OPTOMETRIST';
