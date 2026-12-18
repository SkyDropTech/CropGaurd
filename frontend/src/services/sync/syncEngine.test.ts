import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { closeAndResetDb, DB_NAME, getDb } from '../storage/db.ts'
import { saveReportOffline } from '../storage/reportRepository.ts'
import { getPendingSyncCount } from './syncQueue.ts'
import { syncPendingReports } from './syncEngine.ts'

describe('syncEngine', () => {
  beforeEach(async () => {
    window.sessionStorage.clear()
    await closeAndResetDb()
    await new Promise<void>((resolve) => {
      const req = indexedDB.deleteDatabase(DB_NAME)
      req.onsuccess = () => resolve()
      req.onerror = () => resolve()
      req.onblocked = () => resolve()
    })
  })

  afterEach(async () => {
    await closeAndResetDb()
    vi.restoreAllMocks()
  })

  it('sends canonical class_id (not display disease label) and preserves local image', async () => {
    const saved = await saveReportOffline(
      {
        classId: 'Tomato_Early_blight',
        modelVersion: 'mobilenet_v3_small',
        crop: 'Tomato',
        disease: 'Early Blight',
        confidence: 91,
        imageBlob: new Blob(['leaf-bytes'], { type: 'image/jpeg' }),
      },
      'fallback.png',
    )

    let sentPayload: Record<string, unknown> = {}
    const mockFetch = vi.fn().mockImplementation(async (_url, init) => {
      const form = init?.body as FormData
      sentPayload = JSON.parse(String(form.get('mobile_prediction_json')))
      return {
        ok: true,
        json: async () => ({
          duplicate: false,
          report: {
            server_report_id: 'SRV-ABC123',
            cloud_prediction: {
              class_id: 'Tomato_Early_blight',
              crop: 'Tomato',
              disease: 'Early Blight',
              confidence: 88,
              is_uncertain: false,
            },
            hybrid_comparison: {
              agreement_status: 'agreed',
              disagreement_flagged: false,
              review_status: 'synced',
              reason: 'Agreed',
            },
          },
        }),
      }
    })

    const summary = await syncPendingReports({
      apiBase: 'http://127.0.0.1:8000/api/v1',
      fetcher: mockFetch as unknown as typeof fetch,
      token: 'test-jwt',
    })

    expect(summary).toEqual({ attempted: 1, confirmed: 1, failed: 0 })
    expect(sentPayload.class_id).toBe('Tomato_Early_blight')
    expect(sentPayload.disease).toBe('Early Blight')
    expect(await getPendingSyncCount()).toBe(0)

    const db = await getDb()
    const report = await db.get('reports', saved.id)
    const image = await db.get('images', saved.imageId!)
    expect(report?.syncStatus).toBe('synced')
    expect(report?.hybridComparison?.agreementStatus).toBe('agreed')
    expect(report?.cloudPrediction?.classId).toBe('Tomato_Early_blight')
    expect(image).toBeDefined()
  })

  it('survives transient offline failure, retries, and syncs once', async () => {
    await saveReportOffline(
      {
        classId: 'Potato_Late_blight',
        crop: 'Potato',
        disease: 'Late Blight',
        confidence: 88,
        imageBlob: new Blob(['leaf-bytes'], { type: 'image/jpeg' }),
      },
      'fallback.png',
    )

    const failFetch = vi.fn().mockResolvedValue({ ok: false, status: 503 })
    const first = await syncPendingReports({
      apiBase: 'http://127.0.0.1:8000/api/v1',
      fetcher: failFetch as unknown as typeof fetch,
      token: 'test-jwt',
    })
    expect(first).toEqual({ attempted: 1, confirmed: 0, failed: 1 })
    expect(await getPendingSyncCount()).toBe(1)

    const okFetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        duplicate: false,
        report: { server_report_id: 'SRV-RETRY1' },
      }),
    })
    const second = await syncPendingReports({
      apiBase: 'http://127.0.0.1:8000/api/v1',
      fetcher: okFetch as unknown as typeof fetch,
      token: 'test-jwt',
    })
    expect(second).toEqual({ attempted: 1, confirmed: 1, failed: 0 })
    expect(await getPendingSyncCount()).toBe(0)

    // Subsequent sync finds nothing pending
    const third = await syncPendingReports({
      apiBase: 'http://127.0.0.1:8000/api/v1',
      fetcher: okFetch as unknown as typeof fetch,
      token: 'test-jwt',
    })
    expect(third).toEqual({ attempted: 0, confirmed: 0, failed: 0 })
    expect(okFetch).toHaveBeenCalledTimes(1)
  })

  it('flags missing class_id locally and does not retry infinitely', async () => {
    const db = await getDb()
    await db.put('reports', {
      id: 'CG-NO-CLASS',
      clientId: 'idem-missing',
      idempotencyKey: 'idem-missing',
      createdAt: '2026-12-18T00:00:00Z',
      crop: 'Tomato',
      disease: 'Early Blight',
      confidence: 90,
      status: 'submitted',
      syncStatus: 'pending',
      imageId: 'img-missing',
    })
    await db.put('images', {
      id: 'img-missing',
      blob: new Blob(['x'], { type: 'image/jpeg' }),
      mimeType: 'image/jpeg',
      width: 224,
      height: 224,
      createdAt: '2026-12-18T00:00:00Z',
    })
    await db.put('syncQueue', {
      idempotencyKey: 'idem-missing',
      reportId: 'CG-NO-CLASS',
      imageId: 'img-missing',
      status: 'pending',
      attempts: 0,
      createdAt: '2026-12-18T00:00:00Z',
      updatedAt: '2026-12-18T00:00:00Z',
    })

    const mockFetch = vi.fn()
    const first = await syncPendingReports({
      apiBase: 'http://127.0.0.1:8000/api/v1',
      fetcher: mockFetch as unknown as typeof fetch,
      token: 'test-jwt',
    })
    expect(first).toEqual({ attempted: 1, confirmed: 0, failed: 1 })
    expect(mockFetch).not.toHaveBeenCalled()

    const report = await db.get('reports', 'CG-NO-CLASS')
    expect(report?.status).toBe('pending_review')

    // Second run does not retry permanent class_id validation failure
    const second = await syncPendingReports({
      apiBase: 'http://127.0.0.1:8000/api/v1',
      fetcher: mockFetch as unknown as typeof fetch,
      token: 'test-jwt',
    })
    expect(second).toEqual({ attempted: 0, confirmed: 0, failed: 0 })
  })
})
