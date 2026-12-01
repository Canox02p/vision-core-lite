export const Role = {
    ADMIN: 'ADMIN',
    OPTOMETRIST: 'OPTOMETRIST',
    RECEPTIONIST: 'RECEPTIONIST',
} as const;

export type Role = typeof Role[keyof typeof Role];

export const ROLES: readonly Role[] = Object.values(Role);

export const isRole = (v: unknown): v is Role => typeof v === 'string' && (ROLES as readonly string[]).includes(v);

/** Personal clínico: puede registrar consultas y atender citas. */
export const CLINICAL_ROLES: readonly Role[] = [Role.ADMIN, Role.OPTOMETRIST];

export const isClinicalRole = (role: Role): boolean => CLINICAL_ROLES.includes(role);
