import { useEffect, useState } from 'react'
import { Check, Leaf, LoaderCircle } from 'lucide-react'
import { Navigate, useNavigate } from 'react-router-dom'
import { useFarmer } from '../useFarmer.js'
import { translate } from '../translations.js'

const stages = ['stageUploaded', 'stageDisease', 'stageAdvisory']

export default function AnalyzingPage() {
  const navigate = useNavigate()
  const { language, photo } = useFarmer()
  const [activeStage, setActiveStage] = useState(0)
  const t = (key) => translate(language, key)

  useEffect(() => {
    if (!photo) return undefined

    const timers = [
      window.setTimeout(() => setActiveStage(1), 850),
      window.setTimeout(() => setActiveStage(2), 1750),
      window.setTimeout(() => navigate('/farmer/result', { replace: true }), 2750),
    ]

    return () => timers.forEach(window.clearTimeout)
  }, [navigate, photo])

  if (!photo) return <Navigate replace to="/farmer/capture" />

  const progress = activeStage === 0 ? 20 : activeStage === 1 ? 58 : 88

  return (
    <section aria-live="polite" className="farmer-page analysis-page">
      <div className="analysis-orbit" aria-hidden="true">
        <span className="analysis-orbit__ring" />
        <span className="analysis-orbit__leaf"><Leaf size={37} /></span>
        <LoaderCircle className="analysis-orbit__spinner" size={116} />
      </div>
      <h1>{t('analyzingTitle')}</h1>
      <p className="analysis-subtitle">{t('analyzingSubtitle')}</p>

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
    </section>
  )
}
