import { ArrowRight, CalendarDays, FileText, Leaf } from 'lucide-react'
import { Link } from 'react-router-dom'
import sampleLeaf from '../../../assets/sample-tomato-leaf.png'
import { useFarmer } from '../useFarmer.js'
import { translate } from '../translations.js'

export default function ReportsPage() {
  const { isOnline, isSyncing, language, pendingSyncCount, reports, syncNow } = useFarmer()
  const t = (key) => translate(language, key)

  return (
    <section className="farmer-page reports-page">
      <div className="farmer-page-intro">
        <h1>{t('reportsTitle')}</h1>
        <p>{t('reportsSubtitle')}</p>
      </div>

      {reports.length === 0 ? (
        <div className="reports-empty">
          <span><FileText aria-hidden="true" size={25} /></span>
          <h2>{t('noReports')}</h2>
          <p>{t('noReportsCopy')}</p>
          <Link className="farmer-action farmer-action--primary" to="/farmer/capture">
            {t('startScan')}
          </Link>
        </div>
      ) : (
        <div className="reports-list">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            <p className="reports-count" style={{ margin: 0 }}>
              <FileText aria-hidden="true" size={16} />
              {reports.length} {t('reportCount')}
            </p>
            {pendingSyncCount > 0 && isOnline && (
              <button
                className="farmer-text-button"
                disabled={isSyncing}
                onClick={() => syncNow()}
                style={{
                  padding: '6px 12px',
                  borderRadius: 999,
                  border: '1px solid #0284c7',
                  background: '#e0f2fe',
                  color: '#075985',
                  fontSize: 12,
                  fontWeight: 700,
                }}
                type="button"
              >
                {isSyncing ? t('syncingLabel') : `${t('syncNowButton')} (${pendingSyncCount})`}
              </button>
            )}
          </div>
          {reports.map((report) => {
            const date = new Date(report.createdAt).toLocaleDateString(
              language === 'mr' ? 'mr-IN' : 'en-IN',
              { day: 'numeric', month: 'short', year: 'numeric' },
            )
            const status = ['sample', 'reviewed'].includes(report.status)
              ? report.status
              : 'submitted'

            return (
              <article className="report-card" key={report.id}>
                <img
                  alt={t('diseaseEarlyBlight')}
                  className="report-card__photo"
                  src={report.image || sampleLeaf}
                />
                <div className="report-card__main">
                  <div className="report-card__topline">
                    <span className={`report-status report-status--${status}`}>
                      <span aria-hidden="true" />
                      {t(status)}
                    </span>
                    {report.syncStatus === 'pending' && (
                      <span className="report-sync-badge report-sync-badge--pending">
                        {t('pendingSyncLabel')}
                      </span>
                    )}
                    {report.syncStatus === 'failed' && (
                      <span className="report-sync-badge report-sync-badge--failed">
                        {t('syncFailedLabel')}
                      </span>
                    )}
                    <span className="report-card__confidence">{report.confidence}%</span>
                  </div>
                  <h2>{t('diseaseEarlyBlight')}</h2>
                  <p className="report-card__crop">
                    <Leaf aria-hidden="true" size={15} />
                    {t('tomato')}
                  </p>
                  <p className="report-card__date">
                    <CalendarDays aria-hidden="true" size={14} />
                    {date} · {report.id}
                  </p>
                </div>
                <Link
                  aria-label={`${t('viewReport')}: ${report.id}`}
                  className="report-card__view"
                  to={`/farmer/reports/${report.id}`}
                >
                  <ArrowRight aria-hidden="true" size={19} />
                </Link>
              </article>
            )
          })}
        </div>
      )}
    </section>
  )
}
