/// <reference types="vite/client" />
import {
  getDb,
  type StoredImageRecord,
  type StoredInvestigationImage,
  type StoredInvestigationRecord,
} from '../storage/db.ts'

const DEFAULT_API_BASE = 'http://127.0.0.1:8000/api/v1'
const TOKEN_STORAGE_KEY = 'cropguard-dev-jwt'

function getApiBase(): string {
  const configured = import.meta.env?.VITE_API_BASE_URL
  return typeof configured === 'string' && configured.trim()
    ? configured.trim().replace(/\/$/, '')
    : DEFAULT_API_BASE
}

export async function getFarmerJwt(
  apiBase: string = getApiBase(),
  fetcher: typeof fetch = fetch,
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

export async function storeInvestigationBlob(
  blob: Blob,
  mimeType = 'image/jpeg',
): Promise<string> {
  const db = await getDb()
  const imageId =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? `inv-img-${crypto.randomUUID()}`
      : `inv-img-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
  const record: StoredImageRecord = {
    id: imageId,
    blob,
    mimeType: mimeType || blob.type || 'image/jpeg',
    width: 0,
    height: 0,
    createdAt: new Date().toISOString(),
  }
  await db.put('images', record)
  return imageId
}

export async function saveInvestigationOffline(
  record: StoredInvestigationRecord,
): Promise<StoredInvestigationRecord> {
  const db = await getDb()
  await db.put('investigations', record)
  return record
}

export async function getInvestigationOffline(
  idempotencyKey: string,
): Promise<StoredInvestigationRecord | undefined> {
  const db = await getDb()
  return db.get('investigations', idempotencyKey)
}

export async function appendInvestigationImageOffline(
  idempotencyKey: string,
  imageMeta: StoredInvestigationImage,
): Promise<StoredInvestigationRecord | undefined> {
  const db = await getDb()
  const existing = await db.get('investigations', idempotencyKey)
  if (!existing) return undefined
  const updated: StoredInvestigationRecord = {
    ...existing,
    additionalImages: [...existing.additionalImages, imageMeta],
    syncStatus: 'pending',
    updatedAt: new Date().toISOString(),
  }
  await db.put('investigations', updated)
  return updated
}

export async function syncPendingInvestigations(options?: {
  apiBase?: string
  fetcher?: typeof fetch
  token?: string
}): Promise<{ attempted: number; synced: number; failed: number }> {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return { attempted: 0, synced: 0, failed: 0 }
  }

  const db = await getDb()
  const all = await db.getAll('investigations')
  const pending = all.filter((item) => item.syncStatus !== 'synced')
  if (pending.length === 0) {
    return { attempted: 0, synced: 0, failed: 0 }
  }

  const apiBase = options?.apiBase ?? getApiBase()
  const fetcher = options?.fetcher ?? fetch
  let token = options?.token
  if (!token) {
    try {
      token = await getFarmerJwt(apiBase, fetcher)
    } catch {
      return { attempted: pending.length, synced: 0, failed: pending.length }
    }
  }

  let synced = 0
  let failed = 0

  for (const item of pending) {
    try {
      const slots = item.collectedSlots as Record<string, string | string[] | undefined>
      const payloadBody = {
        idempotency_key: item.idempotencyKey,
        report_id: item.reportId ?? null,
        crop_id: String(slots.crop_name || item.cropId || 'unknown'),
        crop_variety: typeof slots.crop_variety === 'string' ? slots.crop_variety : null,
        growth_stage: typeof slots.growth_stage === 'string' ? slots.growth_stage : null,
        planting_date: typeof slots.planting_date === 'string' ? slots.planting_date : null,
        district: item.location?.district ?? null,
        taluka: item.location?.taluka ?? null,
        village: item.location?.village ?? null,
        coordinates: item.location?.coordinates ?? null,
        notes:
          typeof slots.symptoms_summary === 'string'
            ? slots.symptoms_summary
            : 'Offline anomaly investigation',
        anomaly_reason: item.anomalyReason,
        ai_analysis: item.aiAnalysis ?? null,
        symptoms: Array.isArray(slots.symptoms_list) ? slots.symptoms_list : [],
        affected_plants_count:
          typeof slots.affected_plants_count === 'string' ? slots.affected_plants_count : null,
        field_spread: typeof slots.field_spread === 'string' ? slots.field_spread : null,
        symptom_timeline:
          typeof slots.symptom_timeline === 'string' ? slots.symptom_timeline : null,
        environmental_conditions:
          typeof slots.environmental_conditions_note === 'string'
            ? { recent_rainfall: slots.environmental_conditions_note }
            : null,
        treatment_history:
          typeof slots.treatment_history_note === 'string'
            ? { tried_treatment: slots.treatment_history_note }
            : null,
        conversation_history: item.conversationHistory,
        structured_answers: item.collectedSlots,
        investigation_status: item.investigationComplete
          ? 'Awaiting Officer Review'
          : 'Information Collection In Progress',
      }

      let caseId = item.caseId
      if (!caseId) {
        const createRes = await fetcher(`${apiBase}/field-cases`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify(payloadBody),
        })
        if (!createRes.ok) {
          throw new Error(`Case create failed (${createRes.status})`)
        }
        const created = (await createRes.json()) as { case_id: string }
        caseId = created.case_id
      } else {
        const patchRes = await fetcher(`${apiBase}/field-cases/${caseId}`, {
          method: 'PATCH',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify(payloadBody),
        })
        if (!patchRes.ok) {
          throw new Error(`Case update failed (${patchRes.status})`)
        }
      }

      // Upload original image if stored locally and not yet uploaded
      let originalUploaded = Boolean(item.originalImageUploaded)
      if (item.originalImageId && !originalUploaded) {
        const origRecord = await db.get('images', item.originalImageId)
        if (origRecord) {
          const fd = new FormData()
          fd.append('image', origRecord.blob, `${caseId}-original.jpg`)
          fd.append('purpose', 'original_scan')
          const upRes = await fetcher(`${apiBase}/field-cases/${caseId}/images`, {
            method: 'POST',
            headers: { Authorization: `Bearer ${token}` },
            body: fd,
          })
          if (upRes.ok) {
            originalUploaded = true
          }
        }
      }

      // Upload each additional image idempotently
      const nextImages: StoredInvestigationImage[] = []
      let allImagesUploaded = true
      for (const imgMeta of item.additionalImages) {
        if (imgMeta.uploaded) {
          nextImages.push(imgMeta)
          continue
        }
        const blobRec = await db.get('images', imgMeta.imageId)
        if (!blobRec) {
          nextImages.push(imgMeta)
          continue
        }
        const fd = new FormData()
        fd.append('image', blobRec.blob, `${imgMeta.localId}.jpg`)
        fd.append('purpose', imgMeta.purpose || 'other')
        if (imgMeta.description) {
          fd.append('description', imgMeta.description)
        }
        const imgRes = await fetcher(`${apiBase}/field-cases/${caseId}/images`, {
          method: 'POST',
          headers: { Authorization: `Bearer ${token}` },
          body: fd,
        })
        if (imgRes.ok) {
          nextImages.push({ ...imgMeta, uploaded: true })
        } else {
          allImagesUploaded = false
          nextImages.push(imgMeta)
        }
      }

      const updated: StoredInvestigationRecord = {
        ...item,
        caseId,
        originalImageUploaded: originalUploaded,
        additionalImages: nextImages,
        syncStatus: allImagesUploaded ? 'synced' : 'pending',
        lastError: undefined,
        updatedAt: new Date().toISOString(),
      }
      await db.put('investigations', updated)
      if (allImagesUploaded) {
        synced += 1
      } else {
        failed += 1
      }
    } catch (err) {
      const updated: StoredInvestigationRecord = {
        ...item,
        syncStatus: 'failed',
        lastError: err instanceof Error ? err.message : 'Investigation sync failed',
        updatedAt: new Date().toISOString(),
      }
      await db.put('investigations', updated)
      failed += 1
    }
  }

  return { attempted: pending.length, synced, failed }
}
