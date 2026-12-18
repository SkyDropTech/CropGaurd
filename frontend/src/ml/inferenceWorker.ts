import * as ort from 'onnxruntime-web'
import {
  DEFAULT_UNCERTAINTY_THRESHOLDS,
  evaluatePrediction,
  MODEL_INPUT_SIZE,
  rgbaToNchwFloat32,
  type PredictionResult,
} from './preprocessing.ts'

const MODEL_URL = '/models/mobilenetv3_plantvillage_int8.onnx'
const META_URL = '/models/mobilenetv3_plantvillage_int8.meta.json'

interface ModelMeta {
  architecture?: string
  trained_checkpoint?: boolean
  quantized_int8?: boolean
  temperature?: number
}

export interface WorkerClassifyResponse {
  id: number
  ok: boolean
  result?: PredictionResult & {
    modelVersion: string
    trainedCheckpoint: boolean
  }
  error?: string
}

let sessionPromise: Promise<ort.InferenceSession> | null = null
let metaPromise: Promise<ModelMeta> | null = null

async function getMeta(): Promise<ModelMeta> {
  if (!metaPromise) {
    metaPromise = fetch(META_URL)
      .then((res) => (res.ok ? res.json() : {}))
      .catch(() => ({}))
  }
  return metaPromise
}

async function getSession(): Promise<ort.InferenceSession> {
  if (!sessionPromise) {
    ort.env.wasm.numThreads = 1
    ort.env.wasm.simd = true
    sessionPromise = ort.InferenceSession.create(MODEL_URL, {
      executionProviders: ['wasm'],
      graphOptimizationLevel: 'all',
    })
  }
  return sessionPromise
}

self.onmessage = async (
  event: MessageEvent<{ id: number; rgba: ArrayBuffer; cropFilter?: string }>,
) => {
  const { id, rgba, cropFilter } = event.data
  try {
    const [session, meta] = await Promise.all([getSession(), getMeta()])
    const inputTensorData = rgbaToNchwFloat32(
      new Uint8ClampedArray(rgba),
      MODEL_INPUT_SIZE,
      MODEL_INPUT_SIZE,
    )
    const inputName = session.inputNames[0] ?? 'input'
    const tensor = new ort.Tensor('float32', inputTensorData, [
      1,
      3,
      MODEL_INPUT_SIZE,
      MODEL_INPUT_SIZE,
    ])
    const outputs = await session.run({ [inputName]: tensor })
    const outputName = session.outputNames[0] ?? 'logits'
    const logits = outputs[outputName].data as Float32Array
    const prediction = evaluatePrediction(
      logits,
      DEFAULT_UNCERTAINTY_THRESHOLDS,
      meta.temperature ?? 1.0,
      cropFilter,
    )

    const response: WorkerClassifyResponse = {
      id,
      ok: true,
      result: {
        ...prediction,
        modelVersion: meta.architecture ?? 'mobilenet_v3_small',
        trainedCheckpoint: Boolean(meta.trained_checkpoint),
      },
    }
    self.postMessage(response)
  } catch (error) {
    const response: WorkerClassifyResponse = {
      id,
      ok: false,
      error: error instanceof Error ? error.message : 'On-device inference failed.',
    }
    self.postMessage(response)
  }
}
