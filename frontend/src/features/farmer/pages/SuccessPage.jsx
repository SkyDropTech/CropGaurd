import { useMemo } from 'react'
import { CalendarDays, Check, FileText, MapPin, Sprout } from 'lucide-react'
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom'
import sampleLeaf from '../../../assets/sample-tomato-leaf.png'
import { useFarmer } from '../useFarmer.js'
import { translate } from '../translations.js'

export default function SuccessPage() {
  const navigate = useNavigate()
  const { state } = useLocation()
  const { language, lastSubmitted, reports, setPhoto } = useFarmer()
  const t = (key) => translate(language, key)
  const report = useMemo(
    () =>
      reports.find((item) => item.id === state?.reportId) ??
      lastSubmitted,
    [lastSubmitted, reports, state?.reportId],
  )

  if (!report) return <Navigate replace to="/farmer" />

  const reportDate = new Date(report.createdAt).toLocaleString(
    language === 'mr' ? 'mr-IN' : 'en-IN',
    { dateStyle: 'medium', timeStyle: 'short' },
  )

  return (
    <section className="farmer-page success-page">
      <div aria-hidden="true" className="success-mark">
        <Check size={42} strokeWidth={3} />
      </div>
      <h1>{t('successTitle')}</h1>
      <p className="success-copy">{t('successCopy')}</p>

      <div className="success-report">
        <img alt={t('diseaseEarlyBlight')} src={report.image || sampleLeaf} />
        <div className="success-report__body">
          <strong>{t('diseaseEarlyBlight')}</strong>
          <span>{t('tomato')}</span>
          <span className="success-report__confidence">
            {report.confidence}% {t('confidence')}
          </span>
        </div>
      </div>

      <dl className="success-meta">
        <div>
          <dt><FileText aria-hidden="true" size={18} />{t('reportId')}</dt>
          <dd>{report.id}</dd>
        </div>
        <div>
          <dt><CalendarDays aria-hidden="true" size={18} />{t('dateTime')}</dt>
          <dd>{reportDate}</dd>
        </div>
        <div>
          <dt><MapPin aria-hidden="true" size={18} />{t('location')}</dt>
          <dd>{t('demoLocation')}</dd>
        </div>
      </dl>

      <Link className="farmer-action farmer-action--primary" to={`/farmer/reports/${report.id}`}>
        <FileText aria-hidden="true" size={19} />
        <span>{t('viewReport')}</span>
      </Link>
      <button
        className="farmer-action farmer-action--secondary"
        onClick={() => {
          setPhoto(null)
          navigate('/farmer/capture')
        }}
        type="button"
      >
        <Sprout aria-hidden="true" size={19} />
        <span>{t('scanAnother')}</span>
      </button>
    </section>
  )
}
