import type { Role } from '../domain/role';

/**
 * Quién ejecuta el caso de uso. La capa http lo construye a partir de la
 * sesión (JWT) y es la única vía por la que la aplicación conoce al usuario:
 * los casos de uso nunca leen `req` ni headers.
 */
export interface RequestContext {
    actor: {
        userId: string;
        email: string;
        role: Role;
    };
}
