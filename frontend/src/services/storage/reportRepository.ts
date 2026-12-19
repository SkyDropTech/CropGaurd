import {
  getDb,
  type ReviewStatus,
  type StoredImageRecord,
  type StoredReportRecord,
  type SyncStatus,
} from './db.ts'
import { getCanonicalDiseaseLabel, isValidClassId } from '../../ml/plantVillageClasses.ts'
import { createIdempotencyKey } from '../sync/syncQueue.ts'

const LEGACY_REPORTS_KEY = 'cropguard-farmer-reports'
const MIGRATION_FLAG_KEY = 'cropguard-idb-migrated-v1'
const MAX_STORED_REPORTS = 100

export interface CreateReportInput {
  classId?: string
  modelVersion?: string
  crop: string
  disease: string
  confidence: number
  imageBlob?: Blob | null
  imageDataUrl?: string
  imageWidth?: number
  imageHeight?: number
  qualityWarnings?: string[]
  coordinates?: { lat: number; lng: number } | null
  status?: ReviewStatus
}

export interface HydratedReport extends StoredReportRecord {
  image: string
}

export function dataUrlToBlob(dataUrl: string): Blob | null {
  try {
    const [header, base64] = dataUrl.split(',')
    if (!header || !base64) return null
    const mimeMatch = header.match(/data:([^;]+);base64/)
    const mimeType = mimeMatch?.[1] ?? 'image/jpeg'
    const binary = atob(base64)
    const bytes = new Uint8Array(binary.length)
    for (let i = 0; i < binary.length; i += 1) {
      bytes[i] = binary.charCodeAt(i)
    }
    return new Blob([bytes], { type: mimeType })
  } catch {
    return null
  }
}

export function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result ?? ''))
    reader.onerror = () => reject(reader.error ?? new Error('Unable to read image blob.'))
    reader.readAsDataURL(blob)
  })
}

async function safeObjectUrl(blob: Blob, fallback: string): Promise<string> {
  if (typeof URL !== 'undefined' && typeof URL.createObjectURL === 'function') {
    try {
      return URL.createObjectURL(blob)
    } catch {
      // Fallback for environments (e.g., jsdom/Vitest) where createObjectURL cannot read Blob bytes.
    }
  }
  try {
    const dataUrl = await blobToDataUrl(blob)
    return dataUrl || fallback
  } catch {
    return fallback
  }
}

async function resolveReportImage(
  report: StoredReportRecord,
  imageMap: Map<string, StoredImageRecord>,
  fallbackImage: string,
): Promise<string> {
  if (report.imageId) {
    const record = imageMap.get(report.imageId)
    if (record) {
      return safeObjectUrl(record.blob, report.imageDataUrl || fallbackImage)
    }
  }
  return report.imageDataUrl || fallbackImage
}

export async function saveReportOffline(
  input: CreateReportInput,
  fallbackImage: string,
): Promise<HydratedReport> {
  const db = await getDb()
  const now = new Date().toISOString()
  const id = `CG-${Math.floor(100000 + Math.random() * 900000)}`
  const idempotencyKey = createIdempotencyKey()

  let blob = input.imageBlob ?? null
  if (!blob && input.imageDataUrl && input.imageDataUrl.startsWith('data:')) {
    blob = dataUrlToBlob(input.imageDataUrl)
  }

  const imageId = blob ? `img-${id}` : null

  const tx = db.transaction(['images', 'reports', 'syncQueue'], 'readwrite')

  if (blob && imageId) {
    const imageRecord: StoredImageRecord = {
      id: imageId,
      blob,
      mimeType: blob.type || 'image/jpeg',
      width: input.imageWidth ?? 0,
      height: input.imageHeight ?? 0,
      createdAt: now,
    }
    await tx.objectStore('images').put(imageRecord)
  }

  const hasValidClassId = isValidClassId(input.classId)
  const canonicalDisease = hasValidClassId
    ? (getCanonicalDiseaseLabel(input.classId) ?? input.disease)
    : input.disease
  const syncStatus: SyncStatus = hasValidClassId ? 'pending' : 'failed'
  const status: ReviewStatus = hasValidClassId
    ? (input.status ?? 'submitted')
    : 'pending_review'

  const reportRecord: StoredReportRecord = {
    id,
    clientId: idempotencyKey,
    idempotencyKey,
    createdAt: now,
    classId: input.classId,
    modelVersion: input.modelVersion,
    crop: input.crop,
    disease: canonicalDisease,
    confidence: input.confidence,
    status,
    syncStatus,
    imageId,
    imageDataUrl: blob ? undefined : input.imageDataUrl,
    qualityWarnings: input.qualityWarnings ?? [],
    coordinates: input.coordinates ?? null,
  }
  await tx.objectStore('reports').put(reportRecord)

  if (hasValidClassId) {
    await tx.objectStore('syncQueue').put({
      idempotencyKey,
      reportId: id,
      imageId,
      status: 'pending',
      attempts: 0,
      createdAt: now,
      updatedAt: now,
    })
  }

  await tx.done

  const imageUrl = blob
    ? await safeObjectUrl(blob, input.imageDataUrl || fallbackImage)
    : (input.imageDataUrl || fallbackImage)

  return {
    ...reportRecord,
    image: imageUrl,
  }
}

export async function listReportsOffline(
  fallbackImage: string,
): Promise<HydratedReport[]> {
  const db = await getDb()
  const [reports, images] = await Promise.all([
    db.getAll('reports'),
    db.getAll('images'),
  ])

  const imageMap = new Map(images.map((img) => [img.id, img]))
  const sorted = reports
    .sort((a, b) => {
      const timeA = Date.parse(a.createdAt)
      const timeB = Date.parse(b.createdAt)
      if (!Number.isNaN(timeA) && !Number.isNaN(timeB) && timeA !== timeB) {
        return timeB - timeA
      }
      return b.createdAt.localeCompare(a.createdAt)
    })
    .slice(0, MAX_STORED_REPORTS)

  return Promise.all(
    sorted.map(async (report) => ({
      ...report,
      image: await resolveReportImage(report, imageMap, fallbackImage),
    })),
  )
}

export async function seedDemoReportIfEmpty(
  demoReport: {
    id: string
    createdAt: string
    crop: string
    disease: string
    confidence: number
    status: ReviewStatus
    image: string
  },
): Promise<void> {
  const db = await getDb()
  const count = await db.count('reports')
  if (count > 0) return

  const record: StoredReportRecord = {
    id: demoReport.id,
    clientId: 'demo-client-id',
    idempotencyKey: `demo-${demoReport.id}`,
    createdAt: demoReport.createdAt,
    crop: demoReport.crop,
    disease: demoReport.disease,
    confidence: demoReport.confidence,
    status: demoReport.status,
    syncStatus: 'synced' as SyncStatus,
    imageId: null,
    imageDataUrl: demoReport.image,
  }
  await db.put('reports', record)
}

export async function migrateLocalStorageReports(): Promise<number> {
  if (typeof window === 'undefined' || !window.localStorage) return 0
  if (window.localStorage.getItem(MIGRATION_FLAG_KEY) === '1') return 0

  const raw = window.localStorage.getItem(LEGACY_REPORTS_KEY)
  if (!raw) {
    window.localStorage.setItem(MIGRATION_FLAG_KEY, '1')
    return 0
  }

  let parsed: unknown
  try {
    parsed = JSON.parse(raw)
  } catch {
    window.localStorage.setItem(MIGRATION_FLAG_KEY, '1')
    return 0
  }

  if (!Array.isArray(parsed)) {
    window.localStorage.setItem(MIGRATION_FLAG_KEY, '1')
    return 0
  }

  const db = await getDb()
  let migratedCount = 0

  for (const item of parsed) {
    if (!item || typeof item !== 'object') continue
    const legacy = item as Record<string, unknown>
    const id = typeof legacy.id === 'string' ? legacy.id : null
    if (!id) continue

    const existing = await db.get('reports', id)
    if (existing) continue

    const createdAt =
      typeof legacy.createdAt === 'string' ? legacy.createdAt : new Date().toISOString()
    const status = (
      typeof legacy.status === 'string' ? legacy.status : 'submitted'
    ) as ReviewStatus
    const isSample = status === 'sample'
    const rawImage = typeof legacy.image === 'string' ? legacy.image : undefined
    const blob = rawImage && rawImage.startsWith('data:') ? dataUrlToBlob(rawImage) : null
    const imageId = blob ? `img-${id}` : null
    const idempotencyKey = `migrated-${id}`

    if (blob && imageId) {
      await db.put('images', {
        id: imageId,
        blob,
        mimeType: blob.type || 'image/jpeg',
        width: 0,
        height: 0,
        createdAt,
      })
    }

    await db.put('reports', {
      id,
      clientId: idempotencyKey,
      idempotencyKey,
      createdAt,
      crop: typeof legacy.crop === 'string' ? legacy.crop : 'tomato',
      disease: typeof legacy.disease === 'string' ? legacy.disease : 'earlyBlight',
      confidence: typeof legacy.confidence === 'number' ? legacy.confidence : 94,
      status,
      syncStatus: isSample ? 'synced' : 'pending',
      imageId,
      imageDataUrl: blob ? undefined : rawImage,
    })

    if (!isSample) {
      await db.put('syncQueue', {
        idempotencyKey,
        reportId: id,
        imageId,
        status: 'pending',
        attempts: 0,
        createdAt,
        updatedAt: createdAt,
      })
    }

    migratedCount += 1
  }

  window.localStorage.setItem(MIGRATION_FLAG_KEY, '1')
  return migratedCount
}
