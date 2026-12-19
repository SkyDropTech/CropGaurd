import { useState } from 'react'
import {
  AlertTriangle,
  ArrowRight,
  Check,
  FlaskConical,
  Leaf,
} from 'lucide-react'
import { Navigate, useNavigate } from 'react-router-dom'
import { getDiseaseCareGuidance } from '../../../ml/diseaseGuidance.ts'
import AssistantPanel from '../components/AssistantPanel.jsx'
import { useFarmer } from '../useFarmer.js'
import { translate } from '../translations.js'

export default function ResultPage() {
  const navigate = useNavigate()
  const { diagnosis, isOnline, language, photo, submitReport } = useFarmer()
  const [saving, setSaving] = useState(false)
  const [saveError, setSaveError] = useState('')
  const t = (key) => translate(language, key)

  if (!photo || !photo.coordinates) return <Navigate replace to="/farmer/capture" />

  const cropLabel =
    language === 'mr'
      ? (diagnosis.cropMr || t('tomato'))
      : (diagnosis.cropEn || t('tomato'))
  const diseaseLabel =
    language === 'mr'
      ? (diagnosis.diseaseMr || t('diseaseEarlyBlight'))
      : (diagnosis.diseaseEn || t('diseaseEarlyBlight'))
  const diseaseSubLabel =
    diagnosis.diseaseEn || t('diseaseEarlyBlightEn')
  const careGuidance = getDiseaseCareGuidance(diagnosis.classId, diagnosis.isUncertain)
  const careTitle = language === 'mr' ? careGuidance.titleMr : careGuidance.titleEn
  const careSteps = language === 'mr' ? careGuidance.stepsMr : careGuidance.stepsEn

  async function handleSubmit() {
    if (saving) return
    setSaving(true)
    setSaveError('')
    try {
      const report = await submitReport()
      navigate('/farmer/success', { state: { reportId: report.id } })
    } catch {
      setSaving(false)
      setSaveError(t('saveFailed'))
    }
  }

  return (
    <div className="farmer-page result-page">
      <div className="farmer-page-intro">
        <h1>{t('resultOnDeviceTitle')}</h1>
        <p>{t('onDeviceModelLabel')}</p>
      </div>

      <section className="diagnosis-card">
        <img alt={t('selectedPhoto')} className="diagnosis-photo" src={photo.src} />
        <div className="diagnosis-details">
          <span className="diagnosis-crop">
            <Leaf aria-hidden="true" size={16} />
            {cropLabel}
          </span>
          <h2>{diseaseLabel}</h2>
          <p>{diseaseSubLabel}</p>
          <div className="diagnosis-confidence">
            <div className="diagnosis-confidence__heading">
              <span>{t('confidence')}</span>
              <strong>{diagnosis.confidence}%</strong>
            </div>
            <div
              aria-label={`${diagnosis.confidence}%`}
              aria-valuemax={100}
              aria-valuemin={0}
              aria-valuenow={diagnosis.confidence}
              className="diagnosis-confidence__track"
              role="progressbar"
            >
              <span style={{ width: `${diagnosis.confidence}%` }} />
            </div>
          </div>
        </div>
      </section>

      {diagnosis.isUncertain && (
        <>
          <div className="capture-quality-warning" role="status">
            <AlertTriangle aria-hidden="true" size={18} />
            <div>
              <strong>{t('uncertainTitle')}</strong>
              <p>{t('uncertainBody')}</p>
            </div>
          </div>
          <AssistantPanel
            diagnosis={diagnosis}
            initialLanguage={language}
            isOnline={isOnline}
            photo={photo}
          />
        </>
      )}

      {!diagnosis.trainedCheckpoint && (
        <p className="farmer-offline-note" role="note">
          {t('untrainedModelNote')}
        </p>
      )}

      <section aria-labelledby="treatment-title" className="treatment-card">
        <h2 id="treatment-title">
          <FlaskConical aria-hidden="true" size={20} />
          {careTitle}
        </h2>
        <ul style={{ margin: '10px 0 0', paddingLeft: 18, display: 'grid', gap: 6, fontSize: 14, color: '#334155' }}>
          {careSteps.map((step) => (
            <li key={step}>{step}</li>
          ))}
        </ul>
      </section>

      <p className="advisory-note">
        <AlertTriangle aria-hidden="true" size={16} />
        {t('advisoryNote')}
      </p>

      {!isOnline && (
        <p className="farmer-offline-note" role="status">
          {t('offlineSavedNote')}
        </p>
      )}

      {saveError && <p className="farmer-form-error" role="alert">{saveError}</p>}

      <div className="result-actions">
        <button
          className="farmer-action farmer-action--primary"
          disabled={saving}
          onClick={handleSubmit}
          type="button"
        >
          <Check aria-hidden="true" size={20} />
          <span>{t('saveReport')}</span>
          <ArrowRight aria-hidden="true" className="farmer-action__arrow" size={18} />
        </button>
        <button
          className="farmer-text-button"
          onClick={() => navigate('/farmer/capture')}
          type="button"
        >
          {t('retakeAnalysis')}
        </button>
      </div>
    </div>
  )
}
