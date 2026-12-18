import { useState } from 'react'
import { Camera, Check, ImagePlus, Leaf, RotateCcw, Sun } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import sampleLeaf from '../../../assets/sample-tomato-leaf.png'
import PhotoInputFields from '../components/PhotoPicker.jsx'
import usePhotoPicker from '../hooks/usePhotoPicker.js'
import { useFarmer } from '../useFarmer.js'
import { translate } from '../translations.js'

export default function CapturePage() {
  const navigate = useNavigate()
  const { language, photo, setPhoto } = useFarmer()
  const [imageError, setImageError] = useState('')
  const t = (key) => translate(language, key)
  const picker = usePhotoPicker({ language, onPhoto: handlePhoto })

  function handlePhoto(selectedPhoto) {
    setPhoto(selectedPhoto)
    setImageError('')
  }

  function startAnalysis() {
    if (!photo) {
      setImageError(t('analyzeFirst'))
      return
    }
    navigate('/farmer/analyzing')
  }

  return (
    <>
      <div className="farmer-page farmer-capture">
          <div className="farmer-page-intro">
            <h1>{t('captureTitle')}</h1>
            <p>{t('captureSubtitle')}</p>
          </div>

          <section aria-label={t('preview')} className="capture-preview">
            <img
              alt={photo ? t('selectedPhoto') : t('diseaseEarlyBlight')}
              className="capture-preview__image"
              src={photo?.src || sampleLeaf}
            />
            {!photo && <div className="capture-preview__veil" />}
            <div aria-hidden="true" className={`scan-frame${photo ? ' scan-frame--ready' : ''}`}>
              <span />
              <span />
              <span />
              <span />
            </div>
            {!photo && (
              <div className="capture-preview__hint">
                <Leaf aria-hidden="true" size={18} />
                <span>{t('noPhoto')}</span>
              </div>
            )}
            {photo && (
              <div className="capture-preview__selected">
                <Check aria-hidden="true" size={15} />
                {t('selectedPhoto')}
              </div>
            )}
          </section>

          <div aria-label={t('photoGuide')} className="capture-guides">
            <span><Sun aria-hidden="true" size={17} />{t('sunlight')}</span>
            <span><Leaf aria-hidden="true" size={17} />{t('fullLeaf')}</span>
            <span><Camera aria-hidden="true" size={17} />{t('closePhoto')}</span>
          </div>
          <p className="capture-tip">{t('photoTip')}</p>

          <div className="capture-actions">
            {photo ? (
              <button
                className="farmer-action farmer-action--secondary"
                onClick={picker.openCamera}
                type="button"
              >
                <RotateCcw aria-hidden="true" size={19} />
                <span>{t('retake')}</span>
              </button>
            ) : (
              <button
                className="farmer-action farmer-action--secondary"
                onClick={picker.openCamera}
                type="button"
              >
                <Camera aria-hidden="true" size={20} />
                <span>{t('camera')}</span>
              </button>
            )}
            <button
              className="farmer-action farmer-action--secondary"
              onClick={picker.openGallery}
              type="button"
            >
              <ImagePlus aria-hidden="true" size={20} />
              <span>{t('gallery')}</span>
            </button>
          </div>

          {(picker.error || imageError) && (
            <p className="farmer-form-error" role="alert">{picker.error || imageError}</p>
          )}

          <button
            className="farmer-action farmer-action--primary capture-submit"
            disabled={!photo}
            onClick={startAnalysis}
            type="button"
          >
            <Check aria-hidden="true" size={20} />
            <span>{t('analyze')}</span>
          </button>
      </div>
      <PhotoInputFields picker={picker} />
    </>
  )
}
