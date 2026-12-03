import type { DomainEvent } from '../../../shared/domain/domain-event';
import type { Role } from '../../../shared/domain/role';
import type { IntercomAppointment, ServerMessage } from '../domain/protocol';

/** Envío físico de mensajes (lo implementa el adaptador de Socket.IO). */
export interface RealtimeTransport {
    send(connectionId: string, message: ServerMessage): void;
    close(connectionId: string, code: number, reason: string): void;
}

export interface VerifiedSession {
    userId: string;
    role: Role;
    expiresAt?: Date | undefined;
    /**
     * Ámbito opaco de la sesión (p. ej. el id de la clínica en una instalación
     * multi-clínica). En el Lite no existe; el RoomResolver decide qué hacer.
     */
    scope?: string | undefined;
}

/** Verificación del token de sesión (lo cumple el JwtTokenService de auth). */
export interface SessionVerifier {
    verify(token: string): VerifiedSession | null;
}

export interface RealtimeUserDirectory {
    find(userId: string): Promise<{ name: string; role: Role; active: boolean } | null>;
}

/**
 * Salas: qué conexiones comparten eventos. Aquí hay una sola clínica y una
 * sola sala; con varias organizaciones, la sala sería la organización (a partir
 * del `scope` de la sesión) y así un evento nunca cruza de una a otra.
 */
export interface RoomResolver {
    roomForSession(session: VerifiedSession): string;
    /** null = el evento no se difunde. */
    roomForEvent(event: DomainEvent): string | null;
}

export interface IntercomAppointmentLookup {
    find(appointmentId: string, room: string): Promise<(IntercomAppointment & { status: string }) | null>;
}
