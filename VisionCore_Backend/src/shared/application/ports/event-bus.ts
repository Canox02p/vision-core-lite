import type { DomainEvent } from '../../domain/domain-event';

export type EventHandler<E extends DomainEvent = DomainEvent> = (event: E) => Promise<void>;

/**
 * Bus de eventos de dominio. Permite que módulos externos (integraciones,
 * notificaciones) reaccionen sin que el módulo emisor los conozca (OCP/DIP).
 * `publish` NO espera a los suscriptores: un ERP caído nunca debe romper el
 * flujo principal de la clínica.
 */
export interface EventBus {
    publish(events: readonly DomainEvent[]): Promise<void>;
    subscribe<E extends DomainEvent>(eventName: E['name'], handler: EventHandler<E>): void;
}
