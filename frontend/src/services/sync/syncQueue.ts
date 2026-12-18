import {
  getDb,
  type StoredImageRecord,
  type StoredReportRecord,
  type SyncQueueItem,
  type SyncStatus,
} from '../storage/db.ts'

export function createIdempotencyKey(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID()
  }
  return `cg-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`
}

export async function enqueueSyncItem(
  reportId: string,
  imageId: string | null,
  idempotencyKey: string,
): Promise<SyncQueueItem> {
  const db = await getDb()
  const existing = await db.get('syncQueue', idempotencyKey)
  if (existing) {
    return existing
  }

  const now = new Date().toISOString()
  const item: SyncQueueItem = {
    idempotencyKey,
    reportId,
    imageId,
    status: 'pending',
    attempts: 0,
    createdAt: now,
    updatedAt: now,
  }
  await db.put('syncQueue', item)
  return item
}

export async function listSyncQueue(status?: SyncStatus): Promise<SyncQueueItem[]> {
  const db = await getDb()
  if (status) {
    return db.getAllFromIndex('syncQueue', 'by-status', status)
  }
  return db.getAll('syncQueue')
}

export async function getPendingSyncCount(): Promise<number> {
  const db = await getDb()
  const pending = await db.getAllFromIndex('syncQueue', 'by-status', 'pending')
  const failed = await db.getAllFromIndex('syncQueue', 'by-status', 'failed')
  return pending.length + failed.length
}

export interface SyncConfirmationDetails {
  serverReportId?: string
  cloudPrediction?: StoredReportRecord['cloudPrediction']
  hybridComparison?: StoredReportRecord['hybridComparison']
}

/**
 * Marks a queued report as confirmed by the server.
 * Local images are preserved until explicit retention cleanup; never deleted pre-confirmation.
 */
export async function markSyncConfirmed(
  idempotencyKey: string,
  serverReportIdOrDetails?: string | SyncConfirmationDetails,
): Promise<void> {
  const details: SyncConfirmationDetails =
    typeof serverReportIdOrDetails === 'string'
      ? { serverReportId: serverReportIdOrDetails }
      : (serverReportIdOrDetails ?? {})

  const db = await getDb()
  const tx = db.transaction(['syncQueue', 'reports'], 'readwrite')
  const queueStore = tx.objectStore('syncQueue')
  const reportStore = tx.objectStore('reports')

  const item = await queueStore.get(idempotencyKey)
  if (!item) {
    await tx.done
    return
  }

  const now = new Date().toISOString()
  item.status = 'synced'
  item.updatedAt = now
  if (details.serverReportId) {
    item.serverReportId = details.serverReportId
  }
  await queueStore.put(item)

  const report = await reportStore.get(item.reportId)
  if (report) {
    report.syncStatus = 'synced'
    report.serverConfirmedAt = now
    if (details.serverReportId) {
      report.serverReportId = details.serverReportId
    }
    if (details.cloudPrediction) {
      report.cloudPrediction = details.cloudPrediction
    }
    if (details.hybridComparison) {
      report.hybridComparison = details.hybridComparison
      if (details.hybridComparison.disagreementFlagged) {
        report.status = 'pending_review'
      }
    }
    await reportStore.put(report)
  }

  await tx.done
}

export async function markSyncFailed(
  idempotencyKey: string,
  errorMessage: string,
): Promise<void> {
  const db = await getDb()
  const tx = db.transaction(['syncQueue', 'reports'], 'readwrite')
  const queueStore = tx.objectStore('syncQueue')
  const reportStore = tx.objectStore('reports')

  const item = await queueStore.get(idempotencyKey)
  if (!item) {
    await tx.done
    return
  }

  item.status = 'failed'
  item.attempts += 1
  item.lastError = errorMessage
  item.updatedAt = new Date().toISOString()
  await queueStore.put(item)

  const report = await reportStore.get(item.reportId)
  if (report) {
    report.syncStatus = 'failed'
    await reportStore.put(report)
  }

  await tx.done
}

export async function getQueuedImageRecord(
  imageId: string,
): Promise<StoredImageRecord | undefined> {
  const db = await getDb()
  return db.get('images', imageId)
}

export async function updateReportSyncStatus(
  reportId: string,
  syncStatus: SyncStatus,
): Promise<StoredReportRecord | undefined> {
  const db = await getDb()
  const report = await db.get('reports', reportId)
  if (!report) return undefined
  report.syncStatus = syncStatus
  await db.put('reports', report)
  return report
}
