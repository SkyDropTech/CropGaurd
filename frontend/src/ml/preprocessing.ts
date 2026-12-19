import { PLANT_VILLAGE_CLASSES, type PlantVillageClass } from './plantVillageClasses.ts'

export const MODEL_INPUT_SIZE = 224
const IMAGENET_MEAN = [0.485, 0.456, 0.406] as const
const IMAGENET_STD = [0.229, 0.224, 0.225] as const

export interface UncertaintyThresholds {
  minConfidence: number
  minMargin: number
  maxEntropy: number
}

export function getConfiguredMinConfidence(): number {
  const raw =
    typeof import.meta !== 'undefined' && import.meta.env?.VITE_UNCERTAINTY_MIN_CONFIDENCE
  if (typeof raw === 'string' && raw.trim()) {
    const parsed = Number(raw)
    if (Number.isFinite(parsed) && parsed > 0 && parsed <= 1) {
      return parsed
    }
  }
  return 0.93
}

export const DEFAULT_UNCERTAINTY_THRESHOLDS: UncertaintyThresholds = {
  minConfidence: getConfiguredMinConfidence(),
  minMargin: 0.15,
  maxEntropy: 0.7,
}

export interface PredictionResult {
  classId: string
  cropEn: string
  cropMr: string
  diseaseEn: string
  diseaseMr: string
  healthy: boolean
  confidence: number
  top1Prob: number
  margin: number
  entropy: number
  isUncertain: boolean
  uncertaintyReasons: string[]
  topClass: PlantVillageClass
}

/**
 * Converts 224x224 RGBA pixel bytes into an NCHW Float32 tensor normalized with ImageNet stats.
 */
export function rgbaToNchwFloat32(
  rgba: Uint8ClampedArray,
  width = MODEL_INPUT_SIZE,
  height = MODEL_INPUT_SIZE,
): Float32Array {
  const pixelCount = width * height
  if (rgba.length < pixelCount * 4) {
    throw new RangeError(`Expected at least ${pixelCount * 4} RGBA bytes, got ${rgba.length}.`)
  }

  const tensor = new Float32Array(3 * pixelCount)
  for (let i = 0; i < pixelCount; i += 1) {
    const offset = i * 4
    const r = rgba[offset] / 255
    const g = rgba[offset + 1] / 255
    const b = rgba[offset + 2] / 255

    tensor[i] = (r - IMAGENET_MEAN[0]) / IMAGENET_STD[0]
    tensor[pixelCount + i] = (g - IMAGENET_MEAN[1]) / IMAGENET_STD[1]
    tensor[2 * pixelCount + i] = (b - IMAGENET_MEAN[2]) / IMAGENET_STD[2]
  }
  return tensor
}

export function softmax(logits: ArrayLike<number>): number[] {
  const length = logits.length
  if (length === 0) return []

  let maxLogit = -Infinity
  for (let i = 0; i < length; i += 1) {
    if (logits[i] > maxLogit) maxLogit = logits[i]
  }

  const exps = new Array<number>(length)
  let sum = 0
  for (let i = 0; i < length; i += 1) {
    const value = Math.exp(logits[i] - maxLogit)
    exps[i] = value
    sum += value
  }

  if (sum <= 0) return exps.map(() => 1 / length)
  return exps.map((value) => value / sum)
}

/**
 * Applies softmax and open-set uncertainty checks (confidence, margin, normalized entropy).
 */
const CROP_PREFIX_MAP = {
  tomato: 'Tomato_',
  potato: 'Potato_',
  banana: 'Banana_',
  soybean: 'Soybean_',
  cotton: 'Cotton_',
  onion: 'Onion_',
  sugarcane: 'Sugarcane_',
  pomegranate: 'Pomegranate_',
}

export function evaluatePrediction(
  logits: ArrayLike<number>,
  thresholds: UncertaintyThresholds = DEFAULT_UNCERTAINTY_THRESHOLDS,
  temperature = 1.0,
  cropFilter?: string,
): PredictionResult {
  const safeTemp = temperature > 0 ? temperature : 1.0
  const prefix = cropFilter ? CROP_PREFIX_MAP[cropFilter as keyof typeof CROP_PREFIX_MAP] : undefined
  const scaledLogits = Array.from({ length: logits.length }, (_, i) => {
    const cls = PLANT_VILLAGE_CLASSES[i]
    if (prefix && cls && !cls.id.startsWith(prefix)) {
      return -1e9
    }
    return logits[i] / safeTemp
  })
  const probs = softmax(scaledLogits)
  if (probs.length === 0) {
    throw new Error('Model returned empty logits.')
  }

  let top1Idx = 0
  let top1Prob = -1
  let top2Prob = -1

  for (let i = 0; i < probs.length; i += 1) {
    const p = probs[i]
    if (p > top1Prob) {
      top2Prob = top1Prob
      top1Prob = p
      top1Idx = i
    } else if (p > top2Prob) {
      top2Prob = p
    }
  }

  const margin = top2Prob >= 0 ? top1Prob - top2Prob : top1Prob
  const maxEntropyDenom = Math.log(probs.length)
  let rawEntropy = 0
  for (let i = 0; i < probs.length; i += 1) {
    if (probs[i] > 1e-12) {
      rawEntropy -= probs[i] * Math.log(probs[i])
    }
  }
  const entropy = maxEntropyDenom > 0 ? rawEntropy / maxEntropyDenom : 0

  const uncertaintyReasons: string[] = []
  if (top1Prob < thresholds.minConfidence) uncertaintyReasons.push('low-confidence')
  if (margin < thresholds.minMargin) uncertaintyReasons.push('low-margin')
  if (entropy > thresholds.maxEntropy) uncertaintyReasons.push('high-entropy')

  const isUncertain = uncertaintyReasons.length > 0
  const matchedClass =
    PLANT_VILLAGE_CLASSES[top1Idx] ?? PLANT_VILLAGE_CLASSES[0]

  return {
    classId: isUncertain ? 'unknown' : matchedClass.id,
    cropEn: isUncertain ? 'Uncertain crop' : matchedClass.cropEn,
    cropMr: isUncertain ? 'अनिश्चित पीक' : matchedClass.cropMr,
    diseaseEn: isUncertain ? 'Uncertain / Unknown condition' : matchedClass.diseaseEn,
    diseaseMr: isUncertain ? 'अनिश्चित / अज्ञात स्थिती' : matchedClass.diseaseMr,
    healthy: isUncertain ? false : matchedClass.healthy,
    confidence: Math.round(top1Prob * 100),
    top1Prob,
    margin,
    entropy,
    isUncertain,
    uncertaintyReasons,
    topClass: matchedClass,
  }
}
