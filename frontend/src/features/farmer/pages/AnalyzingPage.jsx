import { useEffect, useState } from 'react'
import { AlertTriangle, Check, Leaf, LoaderCircle } from 'lucide-react'
import { Navigate, useNavigate } from 'react-router-dom'
import { classifyCropPhoto } from '../../../ml/onDeviceClassifier.ts'
import { getMaharashtraCrop } from '../../../ml/maharashtraRegistry.ts'
import { useFarmer } from '../useFarmer.js'
import { translate } from '../translations.js'

const stages = ['stagePreprocess', 'stageInference', 'stagePostprocess']

export default function AnalyzingPage() {
  const navigate = useNavigate()
  const { language, photo, selectedCrop, setDiagnosis } = useFarmer()
  const [activeStage, setActiveStage] = useState(0)
  const [hasError, setHasError] = useState(false)
  const [attempt, setAttempt] = useState(0)
  const t = (key) => translate(language, key)

  useEffect(() => {
    if (!photo) return undefined
    let cancelled = false

    ;(async () => {
      try {
        setHasError(false)
        setActiveStage(0)
        await new Promise((r) => window.setTimeout(r, 150))
        if (cancelled) return

        setActiveStage(1)
        const cropMeta = selectedCrop !== 'auto' ? getMaharashtraCrop(selectedCrop) : undefined
        if (cropMeta && !cropMeta.modelSupported) {
          setActiveStage(2)
          setDiagnosis({
            classId: 'unknown',
            crop: cropMeta.nameEn,
            cropEn: cropMeta.nameEn,
            cropMr: cropMeta.nameMr,
            disease: 'Field case — pending expert review',
            diseaseEn: 'Field case — pending expert review',
            diseaseMr: 'क्षेत्रीय नमुना — तज्ज्ञ तपासणी बाकी',
            confidence: 0,
            isUncertain: true,
            uncertaintyReasons: ['unsupported-maharashtra-crop'],
            trainedCheckpoint: true,
            modelVersion: 'maharashtra-field-intake',
            inferenceSource: 'maharashtra-field-intake',
          })
          await new Promise((r) => window.setTimeout(r, 200))
          if (!cancelled) {
            navigate('/farmer/result', { replace: true })
          }
          return
        }

        const result = await classifyCropPhoto(
          photo.src,
          selectedCrop !== 'auto' ? selectedCrop : undefined,
        )
        if (cancelled) return

        setActiveStage(2)
        setDiagnosis({
          classId: result.classId,
          crop: result.cropEn,
          cropEn: result.cropEn,
          cropMr: result.cropMr,
          disease: result.diseaseEn,
          diseaseEn: result.diseaseEn,
          diseaseMr: result.diseaseMr,
          confidence: result.confidence,
          isUncertain: result.isUncertain,
          uncertaintyReasons: result.uncertaintyReasons,
          trainedCheckpoint: result.trainedCheckpoint,
          modelVersion: result.modelVersion,
          inferenceSource: result.inferenceSource,
        })

        await new Promise((r) => window.setTimeout(r, 250))
        if (!cancelled) {
          navigate('/farmer/result', { replace: true })
        }
      } catch (err) {
        if (!cancelled) {
          console.error('On-device inference error:', err)
          setHasError(true)
        }
      }
    })()

    return () => {
      cancelled = true
    }
  }, [attempt, navigate, photo, selectedCrop, setDiagnosis])

  if (!photo) return <Navigate replace to="/farmer/capture" />

  const progress = activeStage === 0 ? 25 : activeStage === 1 ? 65 : 95

  return (
    <section aria-live="polite" className="farmer-page analysis-page">
      <div className="analysis-orbit" aria-hidden="true">
        <span className="analysis-orbit__ring" />
        <span className="analysis-orbit__leaf"><Leaf size={37} /></span>
        <LoaderCircle className="analysis-orbit__spinner" size={116} />
      </div>
      <h1>{t('analyzingOnDeviceTitle')}</h1>
      <p className="analysis-subtitle">{t('analyzingOnDeviceSubtitle')}</p>

      {hasError ? (
        <div className="capture-quality-warning" role="alert">
          <AlertTriangle aria-hidden="true" size={18} />
          <div>
            <p>{t('inferenceFailed')}</p>
            <div className="result-actions" style={{ marginTop: 10 }}>
              <button
                className="farmer-action farmer-action--primary"
                onClick={() => setAttempt((prev) => prev + 1)}
                type="button"
              >
                {t('retryAnalysis')}
              </button>
              <button
                className="farmer-text-button"
                onClick={() => navigate('/farmer/capture')}
                type="button"
              >
                {t('retake')}
              </button>
            </div>
          </div>
        </div>
      ) : (
        <>
          <div
            aria-label={`${progress}%`}
            aria-valuemax={100}
            aria-valuemin={0}
            aria-valuenow={progress}
            className="analysis-progress"
            role="progressbar"
          >
            <span style={{ width: `${progress}%` }} />
          </div>
          <strong className="analysis-progress__label">{progress}%</strong>

          <ol className="analysis-stages">
            {stages.map((stage, index) => {
              const complete = activeStage > index
              const current = activeStage === index
              return (
                <li
                  aria-current={current ? 'step' : undefined}
                  className={`${complete ? 'is-complete' : ''}${current ? ' is-current' : ''}`}
                  key={stage}
                >
                  <span className="analysis-stages__icon">
                    {complete ? (
                      <Check aria-hidden="true" size={17} />
                    ) : current ? (
                      <LoaderCircle aria-hidden="true" className="analysis-stage-spin" size={17} />
                    ) : (
                      index + 1
                    )}
                  </span>
                  <span>{t(stage)}</span>
                </li>
              )
            })}
          </ol>
        </>
      )}
    </section>
  )
}
