const MAX_IMAGE_SIZE = 15 * 1024 * 1024
const MAX_IMAGE_DIMENSION = 1200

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

export async function preparePhoto(file) {
  if (!file.type.startsWith('image/')) {
    throw new TypeError('image-only')
  }
  if (file.size > MAX_IMAGE_SIZE) {
    throw new RangeError('image-too-large')
  }

  const source = await readFileAsDataUrl(file)
  const image = await loadImage(source)
  const scale = Math.min(
    1,
    MAX_IMAGE_DIMENSION / Math.max(image.naturalWidth, image.naturalHeight),
  )
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.round(image.naturalWidth * scale))
  canvas.height = Math.max(1, Math.round(image.naturalHeight * scale))

  const context = canvas.getContext('2d')
  if (!context) throw new Error('Unable to process the selected photo.')

  context.drawImage(image, 0, 0, canvas.width, canvas.height)

  return {
    name: file.name,
    src: canvas.toDataURL('image/jpeg', 0.78),
  }
}
