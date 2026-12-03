/** Resultado de validar el token que el cliente manda en su primer mensaje. */
export type SocketAuthResult<U> =
    | { ok: true; user: U; room: string; expiresAt?: Date | undefined }
    | { ok: false };

/**
 * Lo que un gateway de sockets necesita de la capa de aplicación. Cada
 * protocolo (tiempo real del personal, chat con clientes…) tiene su propio hub
 * que cumple esto; el transporte (WebSocket, SSE…) vive en infraestructura.
 */
export interface SocketHub<M extends { type: string }, U> {
    authenticate(token: string): Promise<SocketAuthResult<U>>;
    connect(connectionId: string, user: U, room: string): void;
    disconnect(connectionId: string): void;
    handle(connectionId: string, message: M): Promise<void>;
}
