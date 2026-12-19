export type VoiceLang = 'mr' | 'hi' | 'en'

export type VoiceState = 'idle' | 'speaking' | 'paused' | 'listening' | 'processing' | 'error'

const LANG_TO_BCP47: Record<VoiceLang, string> = {
  mr: 'mr-IN',
  hi: 'hi-IN',
  en: 'en-IN',
}

interface SpeechRecognitionAlternativeLike {
  transcript: string
  confidence: number
}

interface SpeechRecognitionResultLike {
  isFinal: boolean
  length: number
  [index: number]: SpeechRecognitionAlternativeLike
}

interface SpeechRecognitionEventLike {
  results: ArrayLike<SpeechRecognitionResultLike>
}

interface SpeechRecognitionErrorEventLike {
  error: string
}

interface SpeechRecognitionLike {
  lang: string
  interimResults: boolean
  maxAlternatives: number
  continuous: boolean
  onstart: (() => void) | null
  onresult: ((event: SpeechRecognitionEventLike) => void) | null
  onerror: ((event: SpeechRecognitionErrorEventLike) => void) | null
  onend: (() => void) | null
  start: () => void
  stop: () => void
  abort: () => void
}

type SpeechRecognitionConstructor = new () => SpeechRecognitionLike

let sharedAudioElement: HTMLAudioElement | null = null
let activeBlobUrl: string | null = null
let activeSpeakRequestId = 0

function getSharedAudioElement(): HTMLAudioElement | null {
  if (typeof Audio === 'undefined') return null
  if (!sharedAudioElement) {
    sharedAudioElement = new Audio()
  }
  return sharedAudioElement
}

export function unlockAudio(): void {
  const audio = getSharedAudioElement()
  if (!audio) return
  try {
    // 1-sample silent WAV to unlock HTMLAudioElement inside a user gesture
    audio.src =
      'data:audio/wav;base64,UklGRigAAABXQVZFZm10IBIAAAABAAEARKwAAIhYAQACABAAAABkYXRhAgAAAAEA'
    void audio.play().catch(() => {})
  } catch {
    // Ignore
  }
}

function revokeActiveBlobUrl(): void {
  if (activeBlobUrl && typeof URL !== 'undefined' && typeof URL.revokeObjectURL === 'function') {
    URL.revokeObjectURL(activeBlobUrl)
    activeBlobUrl = null
  }
}

function getSpeechRecognitionCtor(): SpeechRecognitionConstructor | null {
  if (typeof window === 'undefined') return null
  const win = window as unknown as {
    SpeechRecognition?: SpeechRecognitionConstructor
    webkitSpeechRecognition?: SpeechRecognitionConstructor
  }
  return win.SpeechRecognition || win.webkitSpeechRecognition || null
}

export function isTtsSupported(): boolean {
  return (
    typeof Audio !== 'undefined' ||
    (typeof window !== 'undefined' &&
      'speechSynthesis' in window &&
      typeof SpeechSynthesisUtterance !== 'undefined')
  )
}

export function isSttSupported(): boolean {
  return (
    getSpeechRecognitionCtor() !== null ||
    (typeof navigator !== 'undefined' &&
      Boolean(navigator.mediaDevices?.getUserMedia) &&
      typeof MediaRecorder !== 'undefined')
  )
}

function pickVoiceForLang(lang: VoiceLang): SpeechSynthesisVoice | null {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return null
  const voices = window.speechSynthesis.getVoices()
  if (!voices.length) return null
  const bcp = LANG_TO_BCP47[lang].toLowerCase()
  const short = lang.toLowerCase()
  return (
    voices.find((v) => v.lang.toLowerCase() === bcp) ||
    voices.find((v) => v.lang.toLowerCase().startsWith(short)) ||
    null
  )
}

export function stopSpeaking(): void {
  activeSpeakRequestId += 1
  if (sharedAudioElement) {
    try {
      sharedAudioElement.pause()
      sharedAudioElement.currentTime = 0
    } catch {
      // Ignore audio element stop errors
    }
  }
  revokeActiveBlobUrl()
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    try {
      window.speechSynthesis.cancel()
    } catch {
      // Ignore synthesis cancel errors
    }
  }
}

export function pauseSpeaking(): void {
  if (sharedAudioElement && !sharedAudioElement.paused) {
    try {
      sharedAudioElement.pause()
      return
    } catch {
      // Ignore
    }
  }
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    try {
      window.speechSynthesis.pause()
    } catch {
      // Ignore
    }
  }
}

export function resumeSpeaking(): void {
  if (sharedAudioElement && sharedAudioElement.paused && sharedAudioElement.src) {
    void sharedAudioElement.play().catch(() => {})
    return
  }
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    try {
      window.speechSynthesis.resume()
    } catch {
      // Ignore
    }
  }
}

function speakWithBrowserSynthesis(
  text: string,
  lang: VoiceLang,
  callbacks?: {
    onStart?: () => void
    onEnd?: () => void
    onError?: () => void
  },
): boolean {
  if (
    typeof window === 'undefined' ||
    !('speechSynthesis' in window) ||
    typeof SpeechSynthesisUtterance === 'undefined'
  ) {
    callbacks?.onError?.()
    return false
  }
  try {
    window.speechSynthesis.cancel()
    const utterance = new SpeechSynthesisUtterance(text)
    utterance.lang = LANG_TO_BCP47[lang]
    utterance.rate = 0.94
    utterance.pitch = 1.0
    const matchedVoice = pickVoiceForLang(lang)
    if (matchedVoice) {
      utterance.voice = matchedVoice
    }
    utterance.onstart = () => callbacks?.onStart?.()
    utterance.onend = () => callbacks?.onEnd?.()
    utterance.onerror = () => callbacks?.onError?.()
    window.speechSynthesis.speak(utterance)
    return true
  } catch {
    callbacks?.onError?.()
    return false
  }
}

export function speakText(
  text: string,
  lang: VoiceLang,
  callbacks?: {
    apiBase?: string
    isOnline?: boolean
    onStart?: () => void
    onEnd?: () => void
    onError?: () => void
  },
): boolean {
  if (!text.trim()) {
    callbacks?.onError?.()
    return false
  }
  stopSpeaking()
  const requestId = activeSpeakRequestId

  const canUseBackendTts =
    Boolean(callbacks?.isOnline) &&
    Boolean(callbacks?.apiBase) &&
    typeof Audio !== 'undefined' &&
    typeof fetch !== 'undefined'

  const audio = getSharedAudioElement()
  if (canUseBackendTts && callbacks?.apiBase && audio) {
    const cleanBase = callbacks.apiBase.replace(/\/$/, '')
    const url = `${cleanBase}/assistant/tts?lang=${encodeURIComponent(lang)}&text=${encodeURIComponent(text.slice(0, 950))}`
    ;(async () => {
      try {
        const res = await fetch(url)
        if (!res.ok) throw new Error(`TTS HTTP ${res.status}`)
        const blob = await res.blob()
        if (requestId !== activeSpeakRequestId) return

        const blobUrl = URL.createObjectURL(blob)
        revokeActiveBlobUrl()
        activeBlobUrl = blobUrl

        audio.src = blobUrl
        audio.onplay = () => callbacks?.onStart?.()
        audio.onended = () => {
          revokeActiveBlobUrl()
          callbacks?.onEnd?.()
        }
        audio.onerror = () => {
          revokeActiveBlobUrl()
          speakWithBrowserSynthesis(text, lang, callbacks)
        }
        await audio.play()
      } catch {
        if (requestId !== activeSpeakRequestId) return
        speakWithBrowserSynthesis(text, lang, callbacks)
      }
    })()
    return true
  }

  return speakWithBrowserSynthesis(text, lang, callbacks)
}

function startMediaRecorderFallback(
  lang: VoiceLang,
  options: {
    apiBase?: string
    getToken?: () => Promise<string>
    onStart?: () => void
    onResult: (transcript: string) => void
    onError: (errorCode: string) => void
    onEnd?: () => void
  },
): (() => void) | null {
  if (
    typeof navigator === 'undefined' ||
    !navigator.mediaDevices?.getUserMedia ||
    typeof MediaRecorder === 'undefined' ||
    !options.apiBase ||
    !options.getToken
  ) {
    options.onError('network-blocked')
    return null
  }

  let stopped = false
  let recorder: MediaRecorder | null = null
  let stream: MediaStream | null = null
  let timerId: number | null = null

  ;(async () => {
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true })
      if (stopped) {
        stream.getTracks().forEach((t) => t.stop())
        return
      }
      const chunks: BlobPart[] = []
      recorder = new MediaRecorder(stream)
      recorder.ondataavailable = (e) => {
        if (e.data && e.data.size > 0) chunks.push(e.data)
      }
      recorder.onstop = async () => {
        stream?.getTracks().forEach((t) => t.stop())
        if (stopped || chunks.length === 0) {
          options.onEnd?.()
          return
        }
        try {
          const blob = new Blob(chunks, { type: recorder?.mimeType || 'audio/webm' })
          const token = await options.getToken!()
          const fd = new FormData()
          fd.append('audio', blob, 'voice.webm')
          fd.append('lang', lang)
          const res = await fetch(`${options.apiBase!.replace(/\/$/, '')}/assistant/stt`, {
            method: 'POST',
            headers: { Authorization: `Bearer ${token}` },
            body: fd,
          })
          if (!res.ok) {
            options.onError(res.status === 503 ? 'network-blocked' : 'stt-failed')
            return
          }
          const data = (await res.json()) as { transcript?: string }
          if (data.transcript?.trim()) {
            options.onResult(data.transcript.trim())
          } else {
            options.onError('no-speech')
          }
        } catch {
          options.onError('network-blocked')
        }
      }
      options.onStart?.()
      recorder.start()
      timerId = window.setTimeout(() => {
        if (recorder && recorder.state === 'recording') {
          recorder.stop()
        }
      }, 6500)
    } catch {
      options.onError('not-allowed')
    }
  })()

  return () => {
    stopped = true
    if (timerId !== null) window.clearTimeout(timerId)
    if (recorder && recorder.state === 'recording') {
      try {
        recorder.stop()
      } catch {
        // Ignore
      }
    }
    stream?.getTracks().forEach((t) => t.stop())
  }
}

export function startListening(
  lang: VoiceLang,
  callbacks: {
    apiBase?: string
    getToken?: () => Promise<string>
    onStart?: () => void
    onResult: (transcript: string) => void
    onError: (errorCode: string) => void
    onEnd?: () => void
  },
): (() => void) | null {
  const Ctor = getSpeechRecognitionCtor()
  if (!Ctor) {
    return startMediaRecorderFallback(lang, callbacks)
  }

  let finished = false
  let fallbackCancel: (() => void) | null = null
  const recognition = new Ctor()
  recognition.lang = LANG_TO_BCP47[lang]
  recognition.interimResults = true
  recognition.maxAlternatives = 1
  recognition.continuous = false

  let latestTranscript = ''

  recognition.onstart = () => {
    callbacks.onStart?.()
  }

  recognition.onresult = (event) => {
    let combined = ''
    let isFinal = false
    for (let i = 0; i < event.results.length; i += 1) {
      const item = event.results[i]
      if (item?.[0]?.transcript) {
        combined += item[0].transcript + ' '
      }
      if (item?.isFinal) isFinal = true
    }
    latestTranscript = combined.trim()
    if (isFinal && latestTranscript) {
      finished = true
      callbacks.onResult(latestTranscript)
    }
  }

  recognition.onerror = (event) => {
    finished = true
    if (event.error === 'network' && callbacks.apiBase && callbacks.getToken) {
      fallbackCancel = startMediaRecorderFallback(lang, callbacks)
      return
    }
    callbacks.onError(event.error || 'unknown')
  }

  recognition.onend = () => {
    if (!finished) {
      if (latestTranscript) {
        callbacks.onResult(latestTranscript)
      } else {
        callbacks.onEnd?.()
      }
    }
  }

  try {
    recognition.start()
  } catch {
    callbacks.onError('start-failed')
    return null
  }

  return () => {
    fallbackCancel?.()
    try {
      recognition.abort()
    } catch {
      // Ignore abort errors
    }
  }
}
