import { ArrowRight, Camera, CircleHelp, Leaf, Sun, ShieldCheck } from 'lucide-react'
import { Link } from 'react-router-dom'
import DevDiagnosticsPanel from '../components/DevDiagnosticsPanel.jsx'
import { useFarmer } from '../useFarmer.js'
import { translate } from '../translations.js'

const helpIcons = [Camera, Sun, Leaf, ShieldCheck]
const helpKeys = ['helpStep1', 'helpStep2', 'helpStep3', 'helpStep4']

export default function HelpPage() {
  const { language } = useFarmer()
  const t = (key) => translate(language, key)

  return (
    <section className="farmer-page help-page">
      <div className="farmer-page-intro">
        <span className="help-page__icon"><CircleHelp aria-hidden="true" size={23} /></span>
        <h1>{t('helpTitle')}</h1>
        <p>{t('helpSubtitle')}</p>
      </div>
      <ol className="help-list">
        {helpKeys.map((key, index) => {
          const Icon = helpIcons[index]
          return (
            <li className="help-item" key={key}>
              <span className="help-item__icon"><Icon aria-hidden="true" size={20} /></span>
              <span className="help-item__number">{index + 1}</span>
              <p>{t(key)}</p>
            </li>
          )
        })}
      </ol>
      <Link className="farmer-action farmer-action--primary" to="/farmer/capture">
        <Camera aria-hidden="true" size={20} />
        <span>{t('scanNow')}</span>
        <ArrowRight aria-hidden="true" className="farmer-action__arrow" size={18} />
      </Link>
      <DevDiagnosticsPanel />
    </section>
  )
}
