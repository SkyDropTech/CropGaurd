import { openDB, type DBSchema, type IDBPDatabase } from 'idb'

export type SyncStatus = 'pending' | 'syncing' | 'synced' | 'failed'
export type ReviewStatus = 'sample' | 'pending_review' | 'reviewed' | 'submitted'

export interface StoredImageRecord {
  id: string
  blob: Blob
  mimeType: string
  width: number
  height: number
  createdAt: string
}

export interface StoredReportRecord {
  id: string
  clientId: string
  idempotencyKey: string
  createdAt: string
  classId?: string
  modelVersion?: string
  crop: string
  disease: string
  confidence: number
  status: ReviewStatus
  syncStatus: SyncStatus
  imageId: string | null
  /** Legacy fallback for migrated localStorage demo/sample reports */
  imageDataUrl?: string
  qualityWarnings?: string[]
  coordinates?: { lat: number; lng: number } | null
  serverConfirmedAt?: string
  serverReportId?: string
  cloudPrediction?: {
    classId: string
    crop: string
    disease: string
    confidence: number
    isUncertain: boolean
  }
  hybridComparison?: {
    agreementStatus: string
    disagreementFlagged: boolean
    reviewStatus: string
    reason: string
  }
}

export interface SyncQueueItem {
  idempotencyKey: string
  reportId: string
  imageId: string | null
  status: SyncStatus
  attempts: number
  lastError?: string
  createdAt: string
  updatedAt: string
  serverReportId?: string
}

export interface StoredInvestigationImage {
  localId: string
  imageId: string
  purpose: string
  description?: string
  uploaded: boolean
  createdAt: string
}

export interface StoredInvestigationRecord {
  idempotencyKey: string
  caseId?: string
  reportId?: string
  language: 'mr' | 'hi' | 'en'
  cropId: string
  anomalyReason: string
  aiAnalysis?: {
    mobile_class_id?: string
    mobile_crop?: string
    mobile_disease?: string
    mobile_confidence?: number
    is_uncertain: boolean
    disagreement_flagged?: boolean
    model_version?: string
  }
  location?: {
    district?: string
    taluka?: string
    village?: string
    coordinates?: { lat: number; lng: number; consented: boolean }
  }
  collectedSlots: Record<string, unknown>
  askedTopics: string[]
  skippedTopics: string[]
  conversationHistory: Array<{
    role: 'assistant' | 'farmer'
    text: string
    timestamp: string
    topic?: string
    skipped?: boolean
  }>
  originalImageId?: string
  originalImageUploaded?: boolean
  additionalImages: StoredInvestigationImage[]
  investigationComplete: boolean
  syncStatus: SyncStatus
  lastError?: string
  createdAt: string
  updatedAt: string
}

export interface CropGuardDB extends DBSchema {
  reports: {
    key: string
    value: StoredReportRecord
    indexes: {
      'by-createdAt': string
      'by-syncStatus': SyncStatus
    }
  }
  images: {
    key: string
    value: StoredImageRecord
  }
  syncQueue: {
    key: string
    value: SyncQueueItem
    indexes: {
      'by-status': SyncStatus
      'by-createdAt': string
    }
  }
  investigations: {
    key: string
    value: StoredInvestigationRecord
    indexes: {
      'by-syncStatus': SyncStatus
    }
  }
}

export const DB_NAME = 'cropguard-db'
export const DB_VERSION = 2

let dbPromise: Promise<IDBPDatabase<CropGuardDB>> | null = null

export function getDb(): Promise<IDBPDatabase<CropGuardDB>> {
  if (!dbPromise) {
    dbPromise = openDB<CropGuardDB>(DB_NAME, DB_VERSION, {
      upgrade(db) {
        if (!db.objectStoreNames.contains('reports')) {
          const reportStore = db.createObjectStore('reports', { keyPath: 'id' })
          reportStore.createIndex('by-createdAt', 'createdAt')
          reportStore.createIndex('by-syncStatus', 'syncStatus')
        }

        if (!db.objectStoreNames.contains('images')) {
          db.createObjectStore('images', { keyPath: 'id' })
        }

        if (!db.objectStoreNames.contains('syncQueue')) {
          const queueStore = db.createObjectStore('syncQueue', {
            keyPath: 'idempotencyKey',
          })
          queueStore.createIndex('by-status', 'status')
          queueStore.createIndex('by-createdAt', 'createdAt')
        }

        if (!db.objectStoreNames.contains('investigations')) {
          const invStore = db.createObjectStore('investigations', {
            keyPath: 'idempotencyKey',
          })
          invStore.createIndex('by-syncStatus', 'syncStatus')
        }
      },
    })
  }
  return dbPromise
}

export async function closeAndResetDb(): Promise<void> {
  if (dbPromise) {
    const db = await dbPromise
    db.close()
    dbPromise = null
  }
}
