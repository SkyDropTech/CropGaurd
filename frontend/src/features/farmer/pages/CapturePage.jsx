import { useCallback, useState } from 'react'
import { AlertTriangle, Camera, Check, ImagePlus, Leaf, MapPin, RotateCcw, Sun } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import sampleLeaf from '../../../assets/sample-tomato-leaf.png'
import { MAHARASHTRA_CROPS, getMaharashtraCrop } from '../../../ml/maharashtraRegistry.ts'
import PhotoInputFields from '../components/PhotoPicker.jsx'
import usePhotoPicker from '../hooks/usePhotoPicker.js'
import { useFarmer } from '../useFarmer.js'
import { translate } from '../translations.js'

export default function CapturePage() {
  const navigate = useNavigate()
  const { language, photo, selectedCrop, setPhoto, setSelectedCrop } = useFarmer()
  const [imageError, setImageError] = useState('')
  const [locating, setLocating] = useState(false)
  const [locationError, setLocationError] = useState('')
  const t = (key) => translate(language, key)
  const picker = usePhotoPicker({ language, onPhoto: handlePhoto })
  const cropMeta = selectedCrop !== 'auto' ? getMaharashtraCrop(selectedCrop) : undefined

  const requestLocation = useCallback(
    (targetSrc) => {
      if (typeof navigator === 'undefined' || !navigator.geolocation) {
        setLocationError(translate(language, 'locationRequired'))
        return
      }
      setLocating(true)
      setLocationError('')
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          const coords = {
            lat: Number(pos.coords.latitude.toFixed(6)),
            lng: Number(pos.coords.longitude.toFixed(6)),
          }
          setPhoto((prev) =>
            prev && (!targetSrc || prev.src === targetSrc)
              ? { ...prev, coordinates: coords }
              : prev,
          )
          setLocating(false)
          setLocationError('')
        },
        () => {
          setLocating(false)
          setLocationError(translate(language, 'locationRequired'))
        },
        { enableHighAccuracy: true, timeout: 6000 },
      )
    },
    [language, setPhoto],
  )

  function handlePhoto(selectedPhoto) {
    setPhoto(selectedPhoto)
    setImageError('')
    setLocationError('')
    if (selectedPhoto) {
      requestLocation(selectedPhoto.src)
    }
  }

  function startAnalysis() {
    if (!photo) {
      setImageError(t('analyzeFirst'))
      return
    }
    if (!photo.coordinates) {
      setLocationError(t('locationRequired'))
      requestLocation(photo.src)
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
                <span>{t('selectedPhoto')}</span>
                {photo.coordinates && (
                  <span style={{ marginLeft: 8, fontSize: 11, opacity: 0.9 }}>
                    · GPS {photo.coordinates.lat}, {photo.coordinates.lng}
                  </span>
                )}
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

          {(picker.error || imageError || locationError) && (
            <p className="farmer-form-error" role="alert">{picker.error || imageError || locationError}</p>
          )}

          {photo && (
            <div
              role="status"
              style={{
                marginTop: 10,
                padding: '10px 12px',
                borderRadius: 12,
                border: photo.coordinates ? '1px solid #86efac' : '1px solid #fcd34d',
                background: photo.coordinates ? '#f0fdf4' : '#fffbeb',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 8,
                flexWrap: 'wrap',
                fontSize: 13,
                color: photo.coordinates ? '#166534' : '#92400e',
              }}
            >
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontWeight: 600 }}>
                <MapPin aria-hidden="true" size={16} />
                {photo.coordinates
                  ? `${t('locationCaptured')}: ${photo.coordinates.lat}, ${photo.coordinates.lng}`
                  : locating
                    ? t('locationCapturing')
                    : t('locationRequired')}
              </span>
              {!photo.coordinates && !locating && (
                <button
                  className="farmer-text-button"
                  onClick={() => requestLocation(photo.src)}
                  style={{
                    padding: '6px 10px',
                    borderRadius: 8,
                    border: '1px solid #d97706',
                    background: '#fff',
                    fontSize: 12,
                    fontWeight: 700,
                  }}
                  type="button"
                >
                  {t('enableLocationBtn')}
                </button>
              )}
            </div>
          )}

          <div className="capture-crop-select" style={{ marginTop: 12 }}>
            <label
              htmlFor="farmer-crop-select"
              style={{ display: 'block', fontSize: 13, fontWeight: 700, marginBottom: 6 }}
            >
              {t('selectCropLabel')}
            </label>
            <select
              id="farmer-crop-select"
              onChange={(event) => setSelectedCrop(event.target.value)}
              style={{
                width: '100%',
                padding: '10px 12px',
                borderRadius: 12,
                border: '1px solid #cbd5e1',
                background: '#fff',
                fontSize: 14,
              }}
              value={selectedCrop}
            >
              <option value="auto">{t('autoDetectCrop')}</option>
              {MAHARASHTRA_CROPS.map((crop) => (
                <option key={crop.id} value={crop.id}>
                  {language === 'mr' ? `${crop.nameMr} (${crop.nameEn})` : crop.nameEn}
                </option>
              ))}
            </select>
            {cropMeta && !cropMeta.modelSupported && (
              <p className="farmer-offline-note" role="note">
                {t('fieldDataNote')}
              </p>
            )}
          </div>

          {photo?.qualityWarnings?.length > 0 && (
            <div className="capture-quality-warning" role="status">
              <AlertTriangle aria-hidden="true" size={17} />
              <div>
                <strong>{t('qualityWarningTitle')}</strong>
                <ul>
                  {photo.qualityWarnings.map((warning) => {
                    const key =
                      warning === 'low-resolution'
                        ? 'qualityLowResolution'
                        : warning === 'too-dark'
                          ? 'qualityTooDark'
                          : 'qualityTooBright'
                    return <li key={warning}>{t(key)}</li>
                  })}
                </ul>
              </div>
            </div>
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
