import type { DomainEvent } from '../../../shared/domain/domain-event';

export const SettingsEventNames = {
    Updated: 'settings.updated',
} as const;

export type SettingsUpdatedEvent = DomainEvent<'settings.updated', { name: string }>;
