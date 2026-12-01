export type SyncEntityType = 'APPOINTMENT' | 'PATIENT';
export type SyncStatus = 'PENDING' | 'SYNCED' | 'FAILED';

export interface SyncLink {
    entityType: SyncEntityType;
    entityId: string;
    externalId: string | null;
    status: SyncStatus;
    lastError: string | null;
    attempts: number;
    lastSyncedAt: Date | null;
}

export interface SyncLinkRepository {
    find(entityType: SyncEntityType, entityId: string): Promise<SyncLink | null>;
    save(link: SyncLink): Promise<void>;
}
