import { useCallback, useEffect, useMemo, useState } from 'react'
import sampleLeaf from '../../assets/sample-tomato-leaf.png'
import { FarmerContext } from './farmer-context.js'

const LANGUAGE_KEY = 'cropguard-farmer-language'
const REPORTS_KEY = 'cropguard-farmer-reports'
const LAST_REPORT_KEY = 'cropguard-farmer-last-report'
const MAX_SAVED_REPORTS = 20

const demoReport = {
  id: 'CG-48291',
  createdAt: '2026-12-16T10:24:00.000+05:30',
  crop: 'tomato',
  disease: 'earlyBlight',
  confidence: 94,
  status: 'reviewed',
  image: sampleLeaf,
}

const diagnosis = {
  crop: 'tomato',
  disease: 'earlyBlight',
  confidence: 94,
  product: 'Mancozeb 75% WP',
  dosageMr: '२–२.५ ग्रॅम प्रति लिटर पाणी',
  dosageEn: '2–2.5 g per litre of water',
  intervalMr: '७–१० दिवसांच्या अंतराने',
  intervalEn: 'Repeat at 7–10 day intervals',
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

function readInitialReports() {
  const storedReports = readStorage(REPORTS_KEY)
  if (!storedReports) return [demoReport]

  try {
    const parsedReports = JSON.parse(storedReports)
    if (!Array.isArray(parsedReports)) {
      throw new TypeError('Saved farmer reports must be an array.')
    }
    return parsedReports
  } catch (error) {
    console.error('Unable to load saved farmer reports.', error)
    return [demoReport]
  }
}

function readInitialState() {
  const reports = readInitialReports()
  const lastReportId = readStorage(LAST_REPORT_KEY)
  return {
    lastSubmitted: reports.find((report) => report.id === lastReportId) ?? null,
    reports,
  }
}

export function FarmerProvider({ children }) {
  const [language, setLanguage] = useState(readInitialLanguage)
  const [photo, setPhoto] = useState(null)
  const [initialState] = useState(readInitialState)
  const [reports, setReports] = useState(initialState.reports)
  const [lastSubmitted, setLastSubmitted] = useState(initialState.lastSubmitted)

  useEffect(() => {
    try {
      window.localStorage.setItem(LANGUAGE_KEY, language)
    } catch (error) {
      console.error('Unable to save the farmer language preference.', error)
    }
  }, [language])

  useEffect(() => {
    try {
      window.localStorage.setItem(
        REPORTS_KEY,
        JSON.stringify(reports.slice(0, MAX_SAVED_REPORTS)),
      )
    } catch (error) {
      console.error('Unable to save farmer reports to local storage.', error)
    }
  }, [reports])

  useEffect(() => {
    if (!lastSubmitted) return
    try {
      window.localStorage.setItem(LAST_REPORT_KEY, lastSubmitted.id)
    } catch (error) {
      console.error('Unable to save the last submitted report.', error)
    }
  }, [lastSubmitted])

  const submitReport = useCallback(() => {
    const report = {
      id: `CG-${Math.floor(100000 + Math.random() * 900000)}`,
      createdAt: new Date().toISOString(),
      crop: diagnosis.crop,
      disease: diagnosis.disease,
      confidence: diagnosis.confidence,
      status: 'submitted',
      image: photo?.src ?? sampleLeaf,
    }
    setReports((currentReports) =>
      [report, ...currentReports].slice(0, MAX_SAVED_REPORTS),
    )
    setLastSubmitted(report)
    return report
  }, [photo])

  const value = useMemo(
    () => ({
      diagnosis,
      lastSubmitted,
      language,
      photo,
      reports,
      setLanguage,
      setPhoto,
      submitReport,
    }),
    [language, lastSubmitted, photo, reports, submitReport],
  )

  return <FarmerContext.Provider value={value}>{children}</FarmerContext.Provider>
}
