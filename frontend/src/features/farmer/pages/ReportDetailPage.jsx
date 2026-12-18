import { useEffect, useState } from 'react'
import { AlertTriangle, CalendarDays, CheckCircle2, MapPin, ShieldCheck } from 'lucide-react'
import { Link, Navigate, useParams } from 'react-router-dom'
import AssistantPanel from '../components/AssistantPanel.jsx'
import sampleLeaf from '../../../assets/sample-tomato-leaf.png'
import { useFarmer } from '../useFarmer.js'
import { translate } from '../translations.js'

const API_BASE =
  (typeof import.meta !== 'undefined' && import.meta.env?.VITE_API_BASE_URL) ||
  'http://127.0.0.1:8000/api/v1'

export default function ReportDetailPage() {
  const { reportId } = useParams()
  const { isOnline, language, reports } = useFarmer()
  const t = (key) => translate(language, key)
  const report = reports.find((item) => item.id === reportId)
  const [verifiedCase, setVerifiedCase] = useState(null)

  useEffect(() => {
    if (!report || !isOnline) return undefined
    let cancelled = false
    ;(async () => {
      try {
        const tokenRes = await fetch(`${API_BASE}/auth/token`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ user_id: 'farmer-device-1', role: 'farmer' }),
        })
        if (!tokenRes.ok) return
        const { access_token: token } = await tokenRes.json()
        const res = await fetch(`${API_BASE}/field-cases/my`, {
          headers: { Authorization: `Bearer ${token}` },
        })
        if (!res.ok) return
        const list = await res.json()
        if (!cancelled && Array.isArray(list)) {
          const match = list.find(
            (c) => c.report_id === report.id && c.verification_status === 'expert_verified',
          )
          if (match) setVerifiedCase(match)
        }
      } catch {
        // Offline or backend unreachable; local details still render cleanly.
      }
    })()
    return () => {
      cancelled = true
    }
  }, [isOnline, report])

  if (!report) return <Navigate replace to="/farmer/reports" />

  const date = new Date(report.createdAt).toLocaleString(
    language === 'mr' ? 'mr-IN' : 'en-IN',
    { dateStyle: 'medium', timeStyle: 'short' },
  )

  const displayDisease =
    report.disease === 'earlyBlight' ? t('diseaseEarlyBlight') : report.disease
  const displayCrop = report.crop === 'tomato' ? t('tomato') : report.crop
  const statusKey = ['sample', 'reviewed', 'pending_review'].includes(report.status)
    ? report.status
    : 'submitted'

  return (
    <section className="farmer-page report-detail">
      <div className="farmer-page-intro">
        <h1>{t('reportDetails')}</h1>
        <p>{report.id}</p>
      </div>
      <article className="report-detail-card">
        <img
          alt={displayDisease}
          className="report-detail-card__photo"
          src={report.image || sampleLeaf}
        />
        <div className="report-detail-card__content">
          <div className="report-detail-disease">
            <span className="report-detail-disease__icon">
              <ShieldCheck aria-hidden="true" size={20} />
            </span>
            <div>
              <h2>{displayDisease}</h2>
              <p>{report.classId || t('diseaseEarlyBlightEn')}</p>
            </div>
            <strong>{report.confidence}%</strong>
          </div>

          {report.hybridComparison && (
            <>
              <div
                className={
                  report.hybridComparison.disagreementFlagged
                    ? 'capture-quality-warning'
                    : 'farmer-offline-note'
                }
                role="status"
                style={
                  !report.hybridComparison.disagreementFlagged
                    ? { background: '#dcfce7', color: '#166534' }
                    : undefined
                }
              >
                {report.hybridComparison.disagreementFlagged ? (
                  <AlertTriangle aria-hidden="true" size={16} />
                ) : (
                  <CheckCircle2 aria-hidden="true" size={16} style={{ display: 'inline', marginRight: 6 }} />
                )}
                <span>
                  {report.hybridComparison.disagreementFlagged
                    ? t('hybridDisagreedLabel')
                    : t('hybridAgreedLabel')}
                </span>
              </div>
              {report.hybridComparison.disagreementFlagged && !verifiedCase && (
                <AssistantPanel
                  diagnosis={{
                    classId: report.classId || 'unknown',
                    cropEn: report.crop,
                    isUncertain: true,
                  }}
                  initialLanguage={language}
                  isOnline={isOnline}
                />
              )}
            </>
          )}

          {verifiedCase && (
            <div
              role="status"
              style={{
                marginTop: 10,
                padding: '10px 12px',
                borderRadius: 12,
                background: '#dcfce7',
                color: '#166534',
                fontSize: 13,
              }}
            >
              <strong>{t('expertVerifiedLabel')}:</strong> {verifiedCase.verified_disease} (
              {verifiedCase.verified_crop})
              {verifiedCase.reviewer_notes && <div>{verifiedCase.reviewer_notes}</div>}
            </div>
          )}

          <dl className="report-detail-meta">
            <div><dt>{t('crop')}</dt><dd>{displayCrop}</dd></div>
            <div><dt>{t('dateTime')}</dt><dd><CalendarDays aria-hidden="true" size={15} />{date}</dd></div>
            <div><dt>{t('location')}</dt><dd><MapPin aria-hidden="true" size={15} />{t('demoLocation')}</dd></div>
            <div><dt>{t('reportId')}</dt><dd>{report.id}</dd></div>
            <div><dt>{t('status')}</dt><dd>{statusKey === 'pending_review' ? t('pendingSyncLabel') : t(statusKey)}</dd></div>
          </dl>
        </div>
      </article>
      <Link className="farmer-text-button" to="/farmer/reports">
        {t('reports')}
      </Link>
    </section>
  )
}
