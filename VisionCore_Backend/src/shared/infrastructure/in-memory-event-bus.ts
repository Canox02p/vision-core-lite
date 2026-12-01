import type { DomainEvent } from '../domain/domain-event';
import type { EventBus, EventHandler } from '../application/ports/event-bus';

/**
 * Bus en proceso. Los handlers corren DESPUÉS de responder (setImmediate) y
 * cada fallo se aísla y se registra: un suscriptor roto no afecta a otros ni
 * al caso de uso que publicó. Para garantías de entrega (reintentos tras un
 * reinicio) se sustituiría por un outbox persistente con la misma interfaz.
 */
export class InMemoryEventBus implements EventBus {
    private readonly handlers = new Map<string, EventHandler[]>();

    constructor(private readonly logger: Pick<Console, 'error'> = console) {}

    subscribe<E extends DomainEvent>(eventName: E['name'], handler: EventHandler<E>): void {
        const list = this.handlers.get(eventName) ?? [];
        list.push(handler as EventHandler);
        this.handlers.set(eventName, list);
    }

    async publish(events: readonly DomainEvent[]): Promise<void> {
        for (const event of events) {
            const list = this.handlers.get(event.name) ?? [];
            for (const handler of list) {
                setImmediate(() => {
                    handler(event).catch(err => {
                        this.logger.error(`[event-bus] handler de "${event.name}" falló:`, err);
                    });
                });
            }
        }
    }

    /** Solo para pruebas: ejecuta los handlers y espera a que terminen. */
    async publishAndWait(events: readonly DomainEvent[]): Promise<void> {
        for (const event of events) {
            for (const handler of this.handlers.get(event.name) ?? []) {
                await handler(event);
            }
        }
    }
}
