/** Evento de dominio: algo que YA ocurrió y que otros módulos pueden escuchar. */
export interface DomainEvent<TName extends string = string, TPayload = unknown> {
    readonly name: TName;
    readonly occurredAt: Date;
    /** Usuario que provocó el evento (null si fue el sistema). */
    readonly actorId: string | null;
    readonly payload: TPayload;
}
