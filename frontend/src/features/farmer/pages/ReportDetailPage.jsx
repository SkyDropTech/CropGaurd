import { CalendarDays, MapPin, ShieldCheck } from 'lucide-react'
import { Link, Navigate, useParams } from 'react-router-dom'
import sampleLeaf from '../../../assets/sample-tomato-leaf.png'
import { useFarmer } from '../useFarmer.js'
import { translate } from '../translations.js'

export default function ReportDetailPage() {
  const { reportId } = useParams()
  const { language, reports } = useFarmer()
  const t = (key) => translate(language, key)
  const report = reports.find((item) => item.id === reportId)

  if (!report) return <Navigate replace to="/farmer/reports" />

  const date = new Date(report.createdAt).toLocaleString(
    language === 'mr' ? 'mr-IN' : 'en-IN',
    { dateStyle: 'medium', timeStyle: 'short' },
  )

  return (
    <section className="farmer-page report-detail">
      <div className="farmer-page-intro">
        <h1>{t('reportDetails')}</h1>
        <p>{report.id}</p>
      </div>
      <article className="report-detail-card">
        <img
          alt={t('diseaseEarlyBlight')}
          className="report-detail-card__photo"
          src={report.image || sampleLeaf}
        />
        <div className="report-detail-card__content">
          <div className="report-detail-disease">
            <span className="report-detail-disease__icon">
              <ShieldCheck aria-hidden="true" size={20} />
            </span>
            <div>
              <h2>{t('diseaseEarlyBlight')}</h2>
              <p>{t('diseaseEarlyBlightEn')}</p>
            </div>
            <strong>{report.confidence}%</strong>
          </div>
          <dl className="report-detail-meta">
            <div><dt>{t('crop')}</dt><dd>{t('tomato')}</dd></div>
            <div><dt>{t('dateTime')}</dt><dd><CalendarDays aria-hidden="true" size={15} />{date}</dd></div>
            <div><dt>{t('location')}</dt><dd><MapPin aria-hidden="true" size={15} />{t('demoLocation')}</dd></div>
            <div><dt>{t('reportId')}</dt><dd>{report.id}</dd></div>
            <div><dt>{t('status')}</dt><dd>{t(report.status === 'reviewed' ? 'reviewed' : 'submitted')}</dd></div>
          </dl>
        </div>
      </article>
      <Link className="farmer-text-button" to="/farmer/reports">
        {t('reports')}
      </Link>
    </section>
  )
}
