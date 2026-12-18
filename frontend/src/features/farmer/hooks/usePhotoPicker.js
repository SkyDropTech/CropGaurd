import { useCallback, useEffect, useRef, useState } from 'react'
import { preparePhoto, preparePhotoFromCanvas } from '../imageUtils.js'
import { translate } from '../translations.js'

export default function usePhotoPicker({ language, onPhoto }) {
  const cameraInput = useRef(null)
  const galleryInput = useRef(null)
  const videoRef = useRef(null)
  const streamRef = useRef(null)
  const [error, setError] = useState('')
  const [cameraOpen, setCameraOpen] = useState(false)

  const stopStream = useCallback(() => {
    if (streamRef.current) {
      for (const track of streamRef.current.getTracks()) {
        track.stop()
      }
      streamRef.current = null
    }
  }, [])

  useEffect(() => {
    return () => stopStream()
  }, [stopStream])

  useEffect(() => {
    if (!cameraOpen || !videoRef.current || !streamRef.current) return
    videoRef.current.srcObject = streamRef.current
    videoRef.current.play().catch(() => {})
  }, [cameraOpen])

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

  const openCamera = useCallback(async () => {
    if (
      typeof navigator !== 'undefined' &&
      navigator.mediaDevices &&
      typeof navigator.mediaDevices.getUserMedia === 'function'
    ) {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: 'environment' } },
          audio: false,
        })
        streamRef.current = stream
        setError('')
        setCameraOpen(true)
        return
      } catch {
        // Fall back to native <input capture="environment"> if getUserMedia is blocked/unavailable.
      }
    }
    cameraInput.current?.click()
  }, [])

  const closeCamera = useCallback(() => {
    stopStream()
    setCameraOpen(false)
  }, [stopStream])

  const captureFrame = useCallback(async () => {
    const video = videoRef.current
    if (!video || video.videoWidth === 0 || video.videoHeight === 0) return
    const canvas = document.createElement('canvas')
    canvas.width = video.videoWidth
    canvas.height = video.videoHeight
    const ctx = canvas.getContext('2d')
    if (!ctx) return
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height)

    try {
      const selectedPhoto = await preparePhotoFromCanvas(canvas)
      stopStream()
      setCameraOpen(false)
      setError('')
      onPhoto(selectedPhoto)
    } catch (reason) {
      console.error('Unable to capture frame from camera.', reason)
      setError(translate(language, 'imageReadError'))
    }
  }, [language, onPhoto, stopStream])

  const openGallery = useCallback(() => galleryInput.current?.click(), [])

  return {
    cameraInput,
    cameraOpen,
    captureFrame,
    closeCamera,
    error,
    galleryInput,
    handleFileChange,
    openCamera,
    openGallery,
    videoRef,
  }
}
