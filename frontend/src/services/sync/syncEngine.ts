/// <reference types="vite/client" />
import { isValidClassId } from '../../ml/plantVillageClasses.ts'
import { getDb } from '../storage/db.ts'
import {
  listSyncQueue,
  markSyncConfirmed,
  markSyncFailed,
} from './syncQueue.ts'

const DEFAULT_API_BASE = 'http://127.0.0.1:8000/api/v1'
const TOKEN_STORAGE_KEY = 'cropguard-dev-jwt'

export interface SyncRunSummary {
  attempted: number
  confirmed: number
  failed: number
}

function getApiBase(): string {
  const configured = import.meta.env?.VITE_API_BASE_URL
  return typeof configured === 'string' && configured.trim()
    ? configured.trim().replace(/\/$/, '')
    : DEFAULT_API_BASE
}

async function getFarmerAuthToken(
  apiBase: string,
  fetcher: typeof fetch,
): Promise<string> {
  if (typeof window !== 'undefined' && window.sessionStorage) {
    const cached = window.sessionStorage.getItem(TOKEN_STORAGE_KEY)
    if (cached) return cached
  }

  const res = await fetcher(`${apiBase}/auth/token`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ user_id: 'farmer-device-1', role: 'farmer' }),
  })
  if (!res.ok) {
    throw new Error(`Auth token request failed (${res.status})`)
  }
  const data = (await res.json()) as { access_token: string }
  if (typeof window !== 'undefined' && window.sessionStorage) {
    window.sessionStorage.setItem(TOKEN_STORAGE_KEY, data.access_token)
  }
  return data.access_token
}

export async function syncPendingReports(options?: {
  apiBase?: string
  fetcher?: typeof fetch
  token?: string
}): Promise<SyncRunSummary> {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return { attempted: 0, confirmed: 0, failed: 0 }
  }

  const fetcher = options?.fetcher ?? fetch
  const apiBase = options?.apiBase ?? getApiBase()

  const [pending, failed] = await Promise.all([
    listSyncQueue('pending'),
    listSyncQueue('failed'),
  ])
  const PERMANENT_VALIDATION_PREFIX = 'Invalid or missing class_id'
  const retryableFailed = failed.filter(
    (item) => !item.lastError?.startsWith(PERMANENT_VALIDATION_PREFIX),
  )
  const queue = [...pending, ...retryableFailed]
  if (queue.length === 0) {
    return { attempted: 0, confirmed: 0, failed: 0 }
  }

  const db = await getDb()
  let token = options?.token
  if (!token) {
    try {
      token = await getFarmerAuthToken(apiBase, fetcher)
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unable to authenticate for sync'
      for (const item of queue) {
        await markSyncFailed(item.idempotencyKey, message)
      }
      return { attempted: queue.length, confirmed: 0, failed: queue.length }
    }
  }

  let confirmed = 0
  let failedCount = 0

  for (const item of queue) {
    try {
      const report = await db.get('reports', item.reportId)
      if (!report) {
        await markSyncFailed(item.idempotencyKey, 'Local report missing')
        failedCount += 1
        continue
      }

      const imageRecord = item.imageId ? await db.get('images', item.imageId) : undefined
      if (!imageRecord) {
        await markSyncFailed(item.idempotencyKey, 'Local image blob missing')
        failedCount += 1
        continue
      }

      if (!isValidClassId(report.classId)) {
        report.status = 'pending_review'
        await db.put('reports', report)
        await markSyncFailed(
          item.idempotencyKey,
          `${PERMANENT_VALIDATION_PREFIX}: '${report.classId ?? ''}'`,
        )
        failedCount += 1
        continue
      }

      const formData = new FormData()
      formData.append('client_report_id', report.id)
      formData.append('idempotency_key', item.idempotencyKey)
      formData.append('created_at', report.createdAt)
      formData.append(
        'mobile_prediction_json',
        JSON.stringify({
          class_id: report.classId,
          crop: report.crop,
          disease: report.disease,
          confidence: report.confidence,
          is_uncertain: report.status === 'pending_review' || report.classId === 'unknown',
          model_version: report.modelVersion || 'mobilenet_v3_small',
        }),
      )
      const imageBlob =
        typeof Blob !== 'undefined' && imageRecord.blob instanceof Blob
          ? imageRecord.blob
          : new Blob([], { type: imageRecord.mimeType || 'image/jpeg' })
      formData.append('image', imageBlob, `${report.id}.jpg`)
      if (
        report.coordinates &&
        typeof report.coordinates.lat === 'number' &&
        typeof report.coordinates.lng === 'number'
      ) {
        formData.append('latitude', String(report.coordinates.lat))
        formData.append('longitude', String(report.coordinates.lng))
      }

      const response = await fetcher(`${apiBase}/reports/sync`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
        },
        body: formData,
      })

      if (!response.ok) {
        throw new Error(`Sync failed with HTTP ${response.status}`)
      }

      const payload = (await response.json()) as {
        report?: {
          server_report_id?: string
          cloud_prediction?: {
            class_id: string
            crop: string
            disease: string
            confidence: number
            is_uncertain: boolean
          }
          hybrid_comparison?: {
            agreement_status: string
            disagreement_flagged: boolean
            review_status: string
            reason: string
          }
        }
      }
      await markSyncConfirmed(item.idempotencyKey, {
        serverReportId: payload.report?.server_report_id,
        cloudPrediction: payload.report?.cloud_prediction
          ? {
              classId: payload.report.cloud_prediction.class_id,
              crop: payload.report.cloud_prediction.crop,
              disease: payload.report.cloud_prediction.disease,
              confidence: payload.report.cloud_prediction.confidence,
              isUncertain: payload.report.cloud_prediction.is_uncertain,
            }
          : undefined,
        hybridComparison: payload.report?.hybrid_comparison
          ? {
              agreementStatus: payload.report.hybrid_comparison.agreement_status,
              disagreementFlagged: payload.report.hybrid_comparison.disagreement_flagged,
              reviewStatus: payload.report.hybrid_comparison.review_status,
              reason: payload.report.hybrid_comparison.reason,
            }
          : undefined,
      })
      confirmed += 1
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Sync failed'
      await markSyncFailed(item.idempotencyKey, message)
      failedCount += 1
    }
  }

  return {
    attempted: queue.length,
    confirmed,
    failed: failedCount,
  }
}
