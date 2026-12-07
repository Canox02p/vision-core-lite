import type { DomainEvent } from '../../../shared/domain/domain-event';

export const CatalogEventNames = {
    ItemCreated: 'catalog.item_created',
    ItemUpdated: 'catalog.item_updated',
} as const;

export type CatalogEventName = typeof CatalogEventNames[keyof typeof CatalogEventNames];

export type CatalogItemEvent = DomainEvent<CatalogEventName, { item: { id: string; name: string; active: boolean } }>;
