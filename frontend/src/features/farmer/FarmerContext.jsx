import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import sampleLeaf from '../../assets/sample-tomato-leaf.png'
import { useOnlineStatus } from '../../hooks/useOnlineStatus.ts'
import {
  listReportsOffline,
  migrateLocalStorageReports,
  saveReportOffline,
  seedDemoReportIfEmpty,
} from '../../services/storage/reportRepository.ts'
import { getPendingSyncCount } from '../../services/sync/syncQueue.ts'
import { syncPendingReports } from '../../services/sync/syncEngine.ts'
import { syncPendingInvestigations } from '../../services/sync/investigationSync.ts'
import { FarmerContext } from './farmer-context.js'

const LANGUAGE_KEY = 'cropguard-farmer-language'
const LAST_REPORT_KEY = 'cropguard-farmer-last-report'
const PENDING_PHOTO_KEY = 'cropguard-pending-photo'

function readInitialPhoto() {
  try {
    const raw = window.sessionStorage.getItem(PENDING_PHOTO_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw)
    return parsed && typeof parsed.src === 'string' ? parsed : null
  } catch {
    return null
  }
}

const demoReport = {
  id: 'CG-48291',
  createdAt: '2026-12-16T10:24:00.000+05:30',
  crop: 'tomato',
  disease: 'earlyBlight',
  confidence: 94,
  status: 'sample',
  syncStatus: 'synced',
  image: sampleLeaf,
}

const defaultDiagnosis = {
  classId: 'Tomato_Early_blight',
  crop: 'tomato',
  cropEn: 'Tomato',
  cropMr: 'टोमॅटो',
  disease: 'earlyBlight',
  diseaseEn: 'Early Blight',
  diseaseMr: 'अर्ली ब्लाइट',
  confidence: 94,
  isUncertain: false,
  trainedCheckpoint: false,
  modelVersion: 'demo-sample',
}

function readStorage(key) {
  try {
    return window.localStorage.getItem(key)
  } catch (error) {
    console.error(`Unable to read ${key} from local storage.`, error)
    return null
  }
}

function readInitialLanguage() {
  return readStorage(LANGUAGE_KEY) === 'en' ? 'en' : 'mr'
}

export function FarmerProvider({ children }) {
  const isOnline = useOnlineStatus()
  const [language, setLanguage] = useState(readInitialLanguage)
  const [photo, setPhoto] = useState(readInitialPhoto)
  const [selectedCrop, setSelectedCrop] = useState('auto')
  const [diagnosis, setDiagnosis] = useState(defaultDiagnosis)
  const [reports, setReports] = useState([demoReport])
  const [pendingSyncCount, setPendingSyncCount] = useState(0)
  const [isSyncing, setIsSyncing] = useState(false)
  const [lastSyncSummary, setLastSyncSummary] = useState(null)
  const [lastSubmitted, setLastSubmitted] = useState(null)
  const activeBlobUrlsRef = useRef(new Set())

  const revokeUnusedBlobUrls = useCallback((nextReports) => {
    if (typeof URL === 'undefined' || typeof URL.revokeObjectURL !== 'function') return
    const nextBlobUrls = new Set(
      nextReports
        .map((report) => report.image)
        .filter((url) => typeof url === 'string' && url.startsWith('blob:')),
    )
    for (const url of activeBlobUrlsRef.current) {
      if (!nextBlobUrls.has(url)) {
        URL.revokeObjectURL(url)
      }
    }
    activeBlobUrlsRef.current = nextBlobUrls
  }, [])

  const refreshReports = useCallback(async () => {
    try {
      await migrateLocalStorageReports()
      await seedDemoReportIfEmpty(demoReport)
      const [loadedReports, pendingCount] = await Promise.all([
        listReportsOffline(sampleLeaf),
        getPendingSyncCount(),
      ])
      setReports(loadedReports)
      setPendingSyncCount(pendingCount)

      const lastReportId = readStorage(LAST_REPORT_KEY)
      if (lastReportId) {
        setLastSubmitted(
          loadedReports.find((report) => report.id === lastReportId) ?? null,
        )
      }
    } catch (error) {
      console.error('Unable to initialize offline report storage.', error)
    }
  }, [])

  useEffect(() => {
    let cancelled = false
    ;(async () => {
      try {
        await migrateLocalStorageReports()
        await seedDemoReportIfEmpty(demoReport)
        const [loadedReports, pendingCount] = await Promise.all([
          listReportsOffline(sampleLeaf),
          getPendingSyncCount(),
        ])
        if (cancelled) return
        revokeUnusedBlobUrls(loadedReports)
        setReports(loadedReports)
        setPendingSyncCount(pendingCount)

        const lastReportId = readStorage(LAST_REPORT_KEY)
        if (lastReportId) {
          setLastSubmitted(
            loadedReports.find((report) => report.id === lastReportId) ?? null,
          )
        }
      } catch (error) {
        if (!cancelled) {
          console.error('Unable to initialize offline report storage.', error)
        }
      }
    })()
    return () => {
      cancelled = true
    }
  }, [revokeUnusedBlobUrls])

  useEffect(() => {
    return () => {
      if (typeof URL === 'undefined' || typeof URL.revokeObjectURL !== 'function') return
      for (const url of activeBlobUrlsRef.current) {
        URL.revokeObjectURL(url)
      }
      activeBlobUrlsRef.current.clear()
    }
  }, [])

  useEffect(() => {
    if (!isOnline) return undefined
    let cancelled = false
    ;(async () => {
      await syncPendingInvestigations()
      if (pendingSyncCount === 0) return
      const summary = await syncPendingReports()
      if (!cancelled) {
        setLastSyncSummary(summary)
        if (summary.confirmed > 0) {
          await refreshReports()
        }
      }
    })()
    return () => {
      cancelled = true
    }
  }, [isOnline, pendingSyncCount, refreshReports])

  useEffect(() => {
    try {
      if (photo?.src) {
        window.sessionStorage.setItem(
          PENDING_PHOTO_KEY,
          JSON.stringify({
            name: photo.name,
            src: photo.src,
            width: photo.width,
            height: photo.height,
            qualityWarnings: photo.qualityWarnings ?? [],
            coordinates: photo.coordinates ?? null,
          }),
        )
      } else {
        window.sessionStorage.removeItem(PENDING_PHOTO_KEY)
      }
    } catch {
      // Ignore sessionStorage quota errors for large photos.
    }
  }, [photo])

  useEffect(() => {
    try {
      window.localStorage.setItem(LANGUAGE_KEY, language)
    } catch (error) {
      console.error('Unable to save the farmer language preference.', error)
    }
  }, [language])

  useEffect(() => {
    if (!lastSubmitted) return
    try {
      window.localStorage.setItem(LAST_REPORT_KEY, lastSubmitted.id)
    } catch (error) {
      console.error('Unable to save the last submitted report.', error)
    }
  }, [lastSubmitted])

  const syncNow = useCallback(async () => {
    if (!isOnline || isSyncing) return { attempted: 0, confirmed: 0, failed: 0 }
    setIsSyncing(true)
    try {
      await syncPendingInvestigations()
      const summary = await syncPendingReports()
      setLastSyncSummary(summary)
      await refreshReports()
      return summary
    } finally {
      setIsSyncing(false)
    }
  }, [isOnline, isSyncing, refreshReports])

  const submitReport = useCallback(async () => {
    try {
      const report = await saveReportOffline(
        {
          classId: diagnosis.classId,
          modelVersion: diagnosis.modelVersion,
          crop: diagnosis.cropEn || diagnosis.crop || 'unknown',
          disease: diagnosis.diseaseEn || diagnosis.disease || 'unknown',
          confidence: diagnosis.confidence,
          imageBlob: photo?.blob ?? null,
          imageDataUrl: photo?.src ?? sampleLeaf,
          imageWidth: photo?.width ?? 0,
          imageHeight: photo?.height ?? 0,
          qualityWarnings: photo?.qualityWarnings ?? [],
          coordinates: photo?.coordinates ?? null,
          status: diagnosis.isUncertain ? 'pending_review' : 'submitted',
        },
        sampleLeaf,
      )

      const pendingCount = await getPendingSyncCount()
      setReports((prev) => {
        const next = [report, ...prev.filter((item) => item.id !== report.id)]
        revokeUnusedBlobUrls(next)
        return next
      })
      setPendingSyncCount(pendingCount)
      setLastSubmitted(report)
      return report
    } catch (error) {
      console.error('Unable to save farmer report to IndexedDB.', error)
      throw new Error('report-save-failed', { cause: error })
    }
  }, [diagnosis, photo, revokeUnusedBlobUrls])

  const value = useMemo(
    () => ({
      diagnosis,
      isOnline,
      isSyncing,
      lastSubmitted,
      lastSyncSummary,
      language,
      pendingSyncCount,
      photo,
      refreshReports,
      reports,
      selectedCrop,
      setDiagnosis,
      setLanguage,
      setPhoto,
      setSelectedCrop,
      submitReport,
      syncNow,
    }),
    [
      diagnosis,
      isOnline,
      isSyncing,
      lastSubmitted,
      lastSyncSummary,
      language,
      pendingSyncCount,
      photo,
      refreshReports,
      reports,
      selectedCrop,
      submitReport,
      syncNow,
    ],
  )

  return <FarmerContext.Provider value={value}>{children}</FarmerContext.Provider>
}
