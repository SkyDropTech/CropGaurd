import {
  ArrowRight,
  Camera,
  CheckCircle2,
  ImagePlus,
  Leaf,
  ScanSearch,
  ShieldCheck,
  Sprout,
  Zap,
} from 'lucide-react'
import { Link, useNavigate } from 'react-router-dom'
import farmerBanner from '../../../assets/farmer-banner.png'
import sampleLeaf from '../../../assets/sample-tomato-leaf.png'
import PhotoInputFields from '../components/PhotoPicker.jsx'
import usePhotoPicker from '../hooks/usePhotoPicker.js'
import { useFarmer } from '../useFarmer.js'
import { translate } from '../translations.js'

const features = [
  { icon: Zap, title: 'feature1', description: 'feature1Text' },
  { icon: ScanSearch, title: 'feature2', description: 'feature2Text' },
  { icon: Sprout, title: 'feature3', description: 'feature3Text' },
  { icon: ShieldCheck, title: 'feature4', description: 'feature4Text' },
]

export default function FarmerHome() {
  const navigate = useNavigate()
  const { language, reports, setPhoto } = useFarmer()
  const t = (key) => translate(language, key)
  const recentReport = reports[0]
  const picker = usePhotoPicker({ language, onPhoto: choosePhoto })

  function choosePhoto(photo) {
    setPhoto(photo)
    navigate('/farmer/capture')
  }

  return (
    <>
      <div className="farmer-home">
          <section aria-labelledby="farmer-greeting" className="farmer-welcome">
            <p className="farmer-eyebrow">{t('appName')}</p>
            <h1 id="farmer-greeting">{t('greeting')}</h1>
            <p>{t('welcome')}</p>
          </section>

          <section className="farmer-hero">
            <div className="farmer-hero__copy">
              <span className="farmer-hero__tag">
                <Leaf aria-hidden="true" size={15} />
                {t('tagline')}
              </span>
              <h2>{t('heroTitle')}</h2>
              <p>{t('heroCopy')}</p>
            </div>
            <img
              alt="A farmer checking crops in an Indian field"
              className="farmer-hero__image"
              src={farmerBanner}
            />
          </section>

          <section aria-label={t('cameraCta')} className="farmer-scan-panel">
            <button
              className="farmer-action farmer-action--primary"
              onClick={picker.openCamera}
              type="button"
            >
              <Camera aria-hidden="true" size={23} />
              <span>{t('cameraCta')}</span>
              <ArrowRight aria-hidden="true" className="farmer-action__arrow" size={18} />
            </button>
            <button
              className="farmer-action farmer-action--secondary"
              onClick={picker.openGallery}
              type="button"
            >
              <ImagePlus aria-hidden="true" size={22} />
              <span>{t('galleryCta')}</span>
            </button>
            {picker.error && <p className="farmer-form-error" role="alert">{picker.error}</p>}
          </section>

          <section aria-label={t('feature1')} className="farmer-features">
            {features.map(({ description, icon: Icon, title }) => (
              <article className="farmer-feature" key={title}>
                <span className="farmer-feature__icon">
                  <Icon aria-hidden="true" size={20} />
                </span>
                <div>
                  <h3>{t(title)}</h3>
                  <p>{t(description)}</p>
                </div>
              </article>
            ))}
          </section>

          {recentReport && (
            <section aria-labelledby="recent-diagnosis-heading" className="farmer-recent">
              <div className="farmer-section-heading">
                <h2 id="recent-diagnosis-heading">{t('recentDiagnosis')}</h2>
                <Link to="/farmer/reports">
                  {t('viewAll')}
                  <ArrowRight aria-hidden="true" size={16} />
                </Link>
              </div>
              <Link
                className="farmer-recent-card"
                to={`/farmer/reports/${recentReport.id}`}
              >
                <img
                  alt={t('diseaseEarlyBlight')}
                  src={recentReport.image || sampleLeaf}
                />
                <div className="farmer-recent-card__details">
                  <strong>{t('diseaseEarlyBlight')}</strong>
                  <span>{t('tomato')}</span>
                  <span className="farmer-recent-card__date">
                    <CheckCircle2 aria-hidden="true" size={15} />
                    {new Date(recentReport.createdAt).toLocaleDateString(
                      language === 'mr' ? 'mr-IN' : 'en-IN',
                      { day: 'numeric', month: 'short', year: 'numeric' },
                    )}
                  </span>
                </div>
                <div className="farmer-confidence">
                  <strong>{recentReport.confidence}%</strong>
                  <span>{t('confidence')}</span>
                </div>
              </Link>
            </section>
          )}
      </div>
      <PhotoInputFields picker={picker} />
    </>
  )
}
