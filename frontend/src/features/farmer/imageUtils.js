const MAX_IMAGE_SIZE = 15 * 1024 * 1024
const MAX_IMAGE_DIMENSION = 1200
const MIN_RECOMMENDED_DIMENSION = 224
const ALLOWED_MIME_TYPES = new Set([
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
  'image/heic',
  'image/heif',
])
const IMAGE_EXTENSION_RE = /\.(jpe?g|png|webp|heic|heif)$/i

function isSupportedImageFile(file) {
  if (!file) return false
  if (file.type) {
    return ALLOWED_MIME_TYPES.has(file.type.toLowerCase())
  }
  // Some Android camera intents return an empty MIME type with a .jpg filename.
  return IMAGE_EXTENSION_RE.test(file.name || '')
}

function readFileAsDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(reader.result)
    reader.onerror = () => reject(reader.error ?? new Error('Unable to read image.'))
    reader.readAsDataURL(file)
  })
}

function loadImage(source) {
  return new Promise((resolve, reject) => {
    const image = new Image()
    image.onload = () => resolve(image)
    image.onerror = () => reject(new Error('Unable to decode image.'))
    image.src = source
  })
}

async function decodeFileForCanvas(file) {
  // Prefer ObjectURL on mobile so 12MP+ camera photos don't exhaust memory via base64 strings.
  if (typeof URL !== 'undefined' && typeof URL.createObjectURL === 'function') {
    let objectUrl = ''
    try {
      objectUrl = URL.createObjectURL(file)
      const image = await loadImage(objectUrl)
      return {
        image,
        cleanup: () => URL.revokeObjectURL(objectUrl),
      }
    } catch {
      if (objectUrl) URL.revokeObjectURL(objectUrl)
    }
  }
  const source = await readFileAsDataUrl(file)
  const image = await loadImage(source)
  return { image, cleanup: () => {} }
}

function canvasToBlob(canvas, mimeType, quality) {
  return new Promise((resolve) => {
    if (typeof canvas.toBlob !== 'function') {
      resolve(null)
      return
    }
    canvas.toBlob((blob) => resolve(blob), mimeType, quality)
  })
}

function assessImageQuality(context, width, height, naturalWidth, naturalHeight) {
  const warnings = []
  if (Math.min(naturalWidth, naturalHeight) < MIN_RECOMMENDED_DIMENSION) {
    warnings.push('low-resolution')
  }

  try {
    const { data } = context.getImageData(0, 0, width, height)
    if (data && data.length >= 4) {
      let totalLuminance = 0
      let samples = 0
      const step = Math.max(4, Math.floor(data.length / 4000) * 4)
      for (let i = 0; i + 2 < data.length; i += step) {
        totalLuminance += 0.2126 * data[i] + 0.7152 * data[i + 1] + 0.0722 * data[i + 2]
        samples += 1
      }
      if (samples > 0) {
        const meanLuminance = totalLuminance / samples
        if (meanLuminance < 40) {
          warnings.push('too-dark')
        } else if (meanLuminance > 235) {
          warnings.push('too-bright')
        }
      }
    }
  } catch {
    // Ignore pixel-read failures in restricted canvas environments.
  }

  return warnings
}

export async function preparePhotoFromCanvas(sourceCanvas, name = `camera-${Date.now()}.jpg`) {
  const naturalWidth = sourceCanvas.width || 1
  const naturalHeight = sourceCanvas.height || 1
  const scale = Math.min(1, MAX_IMAGE_DIMENSION / Math.max(naturalWidth, naturalHeight))
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.round(naturalWidth * scale))
  canvas.height = Math.max(1, Math.round(naturalHeight * scale))

  const context = canvas.getContext('2d')
  if (!context) throw new Error('Unable to process the captured photo.')

  context.drawImage(sourceCanvas, 0, 0, canvas.width, canvas.height)

  const qualityWarnings = assessImageQuality(
    context,
    canvas.width,
    canvas.height,
    naturalWidth,
    naturalHeight,
  )
  const src = canvas.toDataURL('image/jpeg', 0.82)
  const blob = await canvasToBlob(canvas, 'image/jpeg', 0.82)

  return {
    name,
    src,
    blob,
    width: canvas.width,
    height: canvas.height,
    qualityWarnings,
  }
}

export async function preparePhoto(file) {
  if (!isSupportedImageFile(file)) {
    throw new TypeError('image-only')
  }
  if (file.size > MAX_IMAGE_SIZE) {
    throw new RangeError('image-too-large')
  }

  const { image, cleanup } = await decodeFileForCanvas(file)
  try {
    const naturalWidth = image.naturalWidth || image.width || 1
    const naturalHeight = image.naturalHeight || image.height || 1
    const scale = Math.min(
      1,
      MAX_IMAGE_DIMENSION / Math.max(naturalWidth, naturalHeight),
    )
    const canvas = document.createElement('canvas')
    canvas.width = Math.max(1, Math.round(naturalWidth * scale))
    canvas.height = Math.max(1, Math.round(naturalHeight * scale))

    const context = canvas.getContext('2d')
    if (!context) throw new Error('Unable to process the selected photo.')

    context.drawImage(image, 0, 0, canvas.width, canvas.height)

    const qualityWarnings = assessImageQuality(
      context,
      canvas.width,
      canvas.height,
      naturalWidth,
      naturalHeight,
    )
    const src = canvas.toDataURL('image/jpeg', 0.78)
    const blob = await canvasToBlob(canvas, 'image/jpeg', 0.78)

    return {
      name: file.name || `camera-${Date.now()}.jpg`,
      src,
      blob,
      width: canvas.width,
      height: canvas.height,
      qualityWarnings,
    }
  } finally {
    cleanup()
  }
}
