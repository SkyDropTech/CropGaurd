import { useState } from 'react'
import {
  AlertTriangle,
  ArrowRight,
  CalendarDays,
  Check,
  Droplets,
  FlaskConical,
  Leaf,
  ShieldCheck,
} from 'lucide-react'
import { Navigate, useNavigate } from 'react-router-dom'
import { useFarmer } from '../useFarmer.js'
import { translate } from '../translations.js'

export default function ResultPage() {
  const navigate = useNavigate()
  const { diagnosis, language, photo, submitReport } = useFarmer()
  const [saving, setSaving] = useState(false)
  const t = (key) => translate(language, key)

  if (!photo) return <Navigate replace to="/farmer/capture" />

  function handleSubmit() {
    if (saving) return
    setSaving(true)
    const report = submitReport()
    navigate('/farmer/success', { state: { reportId: report.id } })
  }

  return (
    <div className="farmer-page result-page">
      <div className="farmer-page-intro">
        <h1>{t('resultTitle')}</h1>
        <p>{t('mockLabel')}</p>
      </div>

      <section className="diagnosis-card">
        <img alt={t('selectedPhoto')} className="diagnosis-photo" src={photo.src} />
        <div className="diagnosis-details">
          <span className="diagnosis-crop">
            <Leaf aria-hidden="true" size={16} />
            {t('tomato')}
          </span>
          <h2>{t('diseaseEarlyBlight')}</h2>
          <p>{t('diseaseEarlyBlightEn')}</p>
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

      <section aria-labelledby="treatment-title" className="treatment-card">
        <h2 id="treatment-title">
          <FlaskConical aria-hidden="true" size={20} />
          {t('treatment')}
        </h2>
        <div className="treatment-row">
          <Leaf aria-hidden="true" size={18} />
          <p><strong>{t('recommendedProduct')}:</strong> {diagnosis.product}</p>
        </div>
        <div className="treatment-row">
          <Droplets aria-hidden="true" size={18} />
          <p>
            <strong>{t('dosage')}:</strong>{' '}
            {language === 'mr' ? diagnosis.dosageMr : diagnosis.dosageEn}
          </p>
        </div>
        <div className="treatment-row">
          <CalendarDays aria-hidden="true" size={18} />
          <p>
            <strong>{t('schedule')}:</strong>{' '}
            {language === 'mr' ? diagnosis.intervalMr : diagnosis.intervalEn}
          </p>
        </div>
        <div className="treatment-safety">
          <ShieldCheck aria-hidden="true" size={19} />
          <p><strong>{t('safety')}:</strong> {t('safetyText')}</p>
        </div>
      </section>

      <p className="advisory-note">
        <AlertTriangle aria-hidden="true" size={16} />
        {t('advisoryNote')}
      </p>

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
