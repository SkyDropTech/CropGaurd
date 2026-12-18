import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { closeAndResetDb, DB_NAME, getDb } from './db.ts'
import {
  listReportsOffline,
  migrateLocalStorageReports,
  saveReportOffline,
  seedDemoReportIfEmpty,
} from './reportRepository.ts'
import {
  enqueueSyncItem,
  getPendingSyncCount,
  listSyncQueue,
  markSyncConfirmed,
  markSyncFailed,
} from '../sync/syncQueue.ts'

async function clearDatabase() {
  await closeAndResetDb()
  await new Promise<void>((resolve, reject) => {
    const req = indexedDB.deleteDatabase(DB_NAME)
    req.onsuccess = () => resolve()
    req.onerror = () => reject(req.error)
    req.onblocked = () => resolve()
  })
}

describe('reportRepository & syncQueue (IndexedDB)', () => {
  beforeEach(async () => {
    window.localStorage.clear()
    await clearDatabase()
  })

  afterEach(async () => {
    await closeAndResetDb()
  })

  it('saves report, image blob, and pending sync item atomically', async () => {
    const blob = new Blob(['leaf-bytes'], { type: 'image/jpeg' })
    const saved = await saveReportOffline(
      {
        classId: 'Tomato_Early_blight',
        crop: 'tomato',
        disease: 'earlyBlight',
        confidence: 94,
        imageBlob: blob,
        imageWidth: 640,
        imageHeight: 480,
      },
      'fallback.png',
    )

    expect(saved.id).toMatch(/^CG-\d{6}$/)
    expect(saved.syncStatus).toBe('pending')
    expect(saved.imageId).toBe(`img-${saved.id}`)

    const db = await getDb()
    const storedImage = await db.get('images', saved.imageId!)
    expect(storedImage).toBeDefined()
    expect(storedImage?.width).toBe(640)

    const queue = await listSyncQueue('pending')
    expect(queue).toHaveLength(1)
    expect(queue[0].idempotencyKey).toBe(saved.idempotencyKey)
    expect(await getPendingSyncCount()).toBe(1)
  })

  it('prevents duplicate sync queue entries for the same idempotencyKey', async () => {
    const first = await enqueueSyncItem('CG-100001', 'img-CG-100001', 'idem-1')
    const second = await enqueueSyncItem('CG-100001', 'img-CG-100001', 'idem-1')

    expect(second).toEqual(first)
    expect(await listSyncQueue()).toHaveLength(1)
  })

  it('marks sync confirmed only after confirmation and preserves local image', async () => {
    const blob = new Blob(['leaf-bytes'], { type: 'image/jpeg' })
    const saved = await saveReportOffline(
      {
        classId: 'Tomato_Early_blight',
        crop: 'tomato',
        disease: 'earlyBlight',
        confidence: 94,
        imageBlob: blob,
      },
      'fallback.png',
    )

    await markSyncConfirmed(saved.idempotencyKey, 'srv-999')

    const db = await getDb()
    const report = await db.get('reports', saved.id)
    const queueItem = await db.get('syncQueue', saved.idempotencyKey)
    const image = await db.get('images', saved.imageId!)

    expect(report?.syncStatus).toBe('synced')
    expect(report?.serverConfirmedAt).toBeDefined()
    expect(queueItem?.status).toBe('synced')
    expect(queueItem?.serverReportId).toBe('srv-999')
    expect(image).toBeDefined()
    expect(await getPendingSyncCount()).toBe(0)
  })

  it('tracks sync failures and increments attempts', async () => {
    const saved = await saveReportOffline(
      {
        classId: 'Tomato_Early_blight',
        crop: 'tomato',
        disease: 'earlyBlight',
        confidence: 94,
      },
      'fallback.png',
    )

    await markSyncFailed(saved.idempotencyKey, 'Network timeout')
    const queue = await listSyncQueue('failed')
    expect(queue).toHaveLength(1)
    expect(queue[0].attempts).toBe(1)
    expect(queue[0].lastError).toBe('Network timeout')
    expect(await getPendingSyncCount()).toBe(1)
  })

  it('migrates legacy localStorage reports into IndexedDB once', async () => {
    window.localStorage.setItem(
      'cropguard-farmer-reports',
      JSON.stringify([
        {
          id: 'CG-111222',
          createdAt: '2026-12-10T10:00:00.000Z',
          crop: 'tomato',
          disease: 'earlyBlight',
          confidence: 94,
          status: 'submitted',
          image: 'fallback.png',
        },
      ]),
    )

    const migrated = await migrateLocalStorageReports()
    expect(migrated).toBe(1)
    expect(await migrateLocalStorageReports()).toBe(0)

    const reports = await listReportsOffline('fallback.png')
    expect(reports).toHaveLength(1)
    expect(reports[0].id).toBe('CG-111222')
    expect(reports[0].syncStatus).toBe('pending')
  })

  it('preserves pre-fix reports without classId and flags invalid classId without enqueueing', async () => {
    const db = await getDb()
    await db.put('reports', {
      id: 'CG-LEGACY',
      clientId: 'legacy-1',
      idempotencyKey: 'legacy-1',
      createdAt: '2026-12-15T10:00:00.000Z',
      crop: 'tomato',
      disease: 'Early Blight',
      confidence: 94,
      status: 'submitted',
      syncStatus: 'synced',
      imageId: null,
    })

    const invalidSaved = await saveReportOffline(
      {
        classId: 'Invalid_Class_XYZ',
        crop: 'tomato',
        disease: 'Unknown',
        confidence: 50,
      },
      'fallback.png',
    )
    expect(invalidSaved.status).toBe('pending_review')
    expect(invalidSaved.syncStatus).toBe('failed')
    expect(await listSyncQueue()).toHaveLength(0)

    const reports = await listReportsOffline('fallback.png')
    expect(reports.map((r) => r.id)).toContain('CG-LEGACY')
  })

  it('sorts mixed timezone ISO timestamps chronologically rather than lexicographically', async () => {
    const db = await getDb()
    // 10:24+05:30 == 04:54:00Z (earlier than 06:00:00Z, even though '10:24' > '06:00' as a string)
    await db.put('reports', {
      id: 'CG-OLDER',
      clientId: 'c1',
      idempotencyKey: 'k1',
      createdAt: '2026-12-16T10:24:00.000+05:30',
      crop: 'tomato',
      disease: 'earlyBlight',
      confidence: 94,
      status: 'sample',
      syncStatus: 'synced',
      imageId: null,
    })
    await db.put('reports', {
      id: 'CG-NEWER',
      clientId: 'c2',
      idempotencyKey: 'k2',
      createdAt: '2026-12-16T06:00:00.000Z',
      crop: 'tomato',
      disease: 'earlyBlight',
      confidence: 94,
      status: 'submitted',
      syncStatus: 'pending',
      imageId: null,
    })

    const reports = await listReportsOffline('fallback.png')
    expect(reports.map((r) => r.id)).toEqual(['CG-NEWER', 'CG-OLDER'])
  })

  it('seeds demo report only when store is empty', async () => {
    await seedDemoReportIfEmpty({
      id: 'CG-48291',
      createdAt: '2026-12-16T10:24:00.000+05:30',
      crop: 'tomato',
      disease: 'earlyBlight',
      confidence: 94,
      status: 'sample',
      image: 'sample.png',
    })

    const reports = await listReportsOffline('fallback.png')
    expect(reports).toHaveLength(1)
    expect(reports[0].status).toBe('sample')
  })
})
