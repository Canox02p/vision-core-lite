import type { PrismaClient } from '@prisma/client';
import type { SyncEntityType, SyncLink, SyncLinkRepository, SyncStatus } from '../application/ports/sync-link.repository';

const PROVIDER = 'ODOO';

export class PrismaSyncLinkRepository implements SyncLinkRepository {
    constructor(private readonly prisma: PrismaClient) {}

    async find(entityType: SyncEntityType, entityId: string): Promise<SyncLink | null> {
        const row = await this.prisma.externalSyncLink.findUnique({
            where: { provider_entityType_entityId: { provider: PROVIDER, entityType, entityId } },
        });
        if (!row) return null;
        return {
            entityType, entityId,
            externalId: row.externalId,
            status: row.status as SyncStatus,
            lastError: row.lastError,
            attempts: row.attempts,
            lastSyncedAt: row.lastSyncedAt,
        };
    }

    async save(link: SyncLink): Promise<void> {
        const data = {
            externalId: link.externalId,
            status: link.status,
            lastError: link.lastError,
            attempts: link.attempts,
            lastSyncedAt: link.lastSyncedAt,
        };
        await this.prisma.externalSyncLink.upsert({
            where: { provider_entityType_entityId: { provider: PROVIDER, entityType: link.entityType, entityId: link.entityId } },
            update: data,
            create: { ...data, provider: PROVIDER, entityType: link.entityType, entityId: link.entityId },
        });
    }
}
