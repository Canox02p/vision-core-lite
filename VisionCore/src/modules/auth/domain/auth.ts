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

/** Datos públicos de la clínica (GET /clinic): los usan el acceso y la página pública. */
export interface ClinicInfo {
  name: string;
  odooEnabled: boolean;
  /** Zona horaria IANA (las fechas de la agenda pública se calculan en ella). */
  timezone?: string;
  defaultAppointmentMinutes?: number;
  /** 0 = domingo … 6 = sábado; null = cerrado. */
  businessHours?: Array<{ open: string; close: string } | null>;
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
