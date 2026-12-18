import { MODEL_INPUT_SIZE, type PredictionResult } from './preprocessing.ts'
import type { WorkerClassifyResponse } from './inferenceWorker.ts'

export interface OnDeviceDiagnosis extends PredictionResult {
  modelVersion: string
  trainedCheckpoint: boolean
  inferenceSource: 'on-device-onnx'
}

let workerInstance: Worker | null = null
let requestCounter = 0

function getWorker(): Worker {
  if (!workerInstance) {
    workerInstance = new Worker(new URL('./inferenceWorker.ts', import.meta.url), {
      type: 'module',
    })
  }
  return workerInstance
}

function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image()
    image.onload = () => resolve(image)
    image.onerror = () => reject(new Error('Unable to decode image for on-device analysis.'))
    image.src = src
  })
}

async function extract224Rgba(imageSrc: string): Promise<Uint8ClampedArray> {
  const image = await loadImageElement(imageSrc)
  const canvas = document.createElement('canvas')
  canvas.width = MODEL_INPUT_SIZE
  canvas.height = MODEL_INPUT_SIZE

  const ctx = canvas.getContext('2d')
  if (!ctx) {
    throw new Error('Unable to initialize 2D canvas for model preprocessing.')
  }

  ctx.drawImage(image, 0, 0, MODEL_INPUT_SIZE, MODEL_INPUT_SIZE)
  return ctx.getImageData(0, 0, MODEL_INPUT_SIZE, MODEL_INPUT_SIZE).data
}

export async function classifyCropPhoto(
  imageSrc: string,
  cropFilter?: string,
): Promise<OnDeviceDiagnosis> {
  if (typeof Worker === 'undefined') {
    throw new Error('Web Workers are not supported in this environment.')
  }

  const rgba = await extract224Rgba(imageSrc)
  const worker = getWorker()
  const requestId = ++requestCounter

  return new Promise((resolve, reject) => {
    const timeoutId = window.setTimeout(() => {
      cleanup()
      reject(new Error('On-device inference timed out.'))
    }, 30000)

    function handleMessage(event: MessageEvent<WorkerClassifyResponse>) {
      if (event.data.id !== requestId) return
      cleanup()
      if (event.data.ok && event.data.result) {
        resolve({
          ...event.data.result,
          inferenceSource: 'on-device-onnx',
        })
      } else {
        reject(new Error(event.data.error || 'On-device inference failed.'))
      }
    }

    function handleError(event: ErrorEvent) {
      cleanup()
      reject(new Error(event.message || 'Inference worker error.'))
    }

    function cleanup() {
      window.clearTimeout(timeoutId)
      worker.removeEventListener('message', handleMessage)
      worker.removeEventListener('error', handleError)
    }

    worker.addEventListener('message', handleMessage)
    worker.addEventListener('error', handleError)

    const buffer = rgba.buffer.slice(rgba.byteOffset, rgba.byteOffset + rgba.byteLength)
    worker.postMessage({ id: requestId, rgba: buffer, cropFilter }, [buffer])
  })
}
