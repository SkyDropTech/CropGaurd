import { useCallback, useRef, useState } from 'react'
import { preparePhoto } from '../imageUtils.js'
import { translate } from '../translations.js'

export default function usePhotoPicker({ language, onPhoto }) {
  const cameraInput = useRef(null)
  const galleryInput = useRef(null)
  const [error, setError] = useState('')

  async function handleFileChange(event) {
    const input = event.currentTarget
    const file = input.files?.[0]
    input.value = ''
    if (!file) return

    try {
      const selectedPhoto = await preparePhoto(file)
      setError('')
      onPhoto(selectedPhoto)
    } catch (reason) {
      if (reason instanceof TypeError && reason.message === 'image-only') {
        setError(translate(language, 'imageOnly'))
      } else if (reason instanceof RangeError && reason.message === 'image-too-large') {
        setError(translate(language, 'imageTooLarge'))
      } else {
        console.error('Unable to prepare the selected crop photo.', reason)
        setError(translate(language, 'imageReadError'))
      }
    }
  }

  const openCamera = useCallback(() => cameraInput.current?.click(), [])
  const openGallery = useCallback(() => galleryInput.current?.click(), [])

  return { cameraInput, error, galleryInput, handleFileChange, openCamera, openGallery }
}
