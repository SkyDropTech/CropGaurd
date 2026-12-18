import { Camera, X } from 'lucide-react'

export default function PhotoInputFields({ picker }) {
  return (
    <>
      <input
        accept="image/*"
        capture="environment"
        className="farmer-file-input"
        onChange={picker.handleFileChange}
        ref={picker.cameraInput}
        type="file"
      />
      <input
        accept="image/*"
        className="farmer-file-input"
        onChange={picker.handleFileChange}
        ref={picker.galleryInput}
        type="file"
      />
      {picker.cameraOpen && (
        <div
          aria-label="Live leaf camera"
          aria-modal="true"
          role="dialog"
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 9999,
            background: '#000',
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'space-between',
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'flex-end', padding: 14 }}>
            <button
              aria-label="Close camera"
              onClick={picker.closeCamera}
              style={{
                background: 'rgba(255,255,255,0.2)',
                color: '#fff',
                border: 'none',
                borderRadius: 999,
                padding: 10,
                display: 'inline-flex',
              }}
              type="button"
            >
              <X size={22} />
            </button>
          </div>
          <video
            autoPlay
            muted
            playsInline
            ref={picker.videoRef}
            style={{ width: '100%', maxHeight: '72vh', objectFit: 'contain' }}
          />
          <div style={{ padding: 20, display: 'flex', justifyContent: 'center', gap: 12 }}>
            <button
              className="farmer-action farmer-action--primary"
              onClick={picker.captureFrame}
              style={{ maxWidth: 260 }}
              type="button"
            >
              <Camera aria-hidden="true" size={20} />
              <span>Capture Leaf</span>
            </button>
          </div>
        </div>
      )}
    </>
  )
}
