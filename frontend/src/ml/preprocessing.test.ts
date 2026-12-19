import { describe, expect, it } from 'vitest'
import {
  evaluatePrediction,
  MODEL_INPUT_SIZE,
  rgbaToNchwFloat32,
  softmax,
} from './preprocessing.ts'

describe('M2 ONNX preprocessing & open-set uncertainty rejection', () => {
  it('converts 224x224 RGBA pixels into normalized NCHW Float32Array', () => {
    const rgba = new Uint8ClampedArray(MODEL_INPUT_SIZE * MODEL_INPUT_SIZE * 4)
    // Set first pixel to pure white (255, 255, 255, 255)
    rgba[0] = 255
    rgba[1] = 255
    rgba[2] = 255
    rgba[3] = 255

    const tensor = rgbaToNchwFloat32(rgba)
    expect(tensor.length).toBe(3 * MODEL_INPUT_SIZE * MODEL_INPUT_SIZE)

    const planeSize = MODEL_INPUT_SIZE * MODEL_INPUT_SIZE
    // (1 - 0.485) / 0.229 ≈ 2.2489
    expect(tensor[0]).toBeCloseTo((1 - 0.485) / 0.229, 3)
    expect(tensor[planeSize]).toBeCloseTo((1 - 0.456) / 0.224, 3)
    expect(tensor[2 * planeSize]).toBeCloseTo((1 - 0.406) / 0.225, 3)
  })

  it('computes numerically stable softmax probabilities', () => {
    const probs = softmax([1000, 1000, 998])
    expect(probs.reduce((a, b) => a + b, 0)).toBeCloseTo(1, 5)
    expect(probs[0]).toBeCloseTo(probs[1], 5)
    expect(probs[0]).toBeGreaterThan(probs[2])
  })

  it('accepts a clear, high-confidence 8-crop prediction (>= 93%)', () => {
    const logits = new Array(44).fill(-4)
    logits[35] = 6 // Tomato_Early_blight

    const result = evaluatePrediction(logits)
    expect(result.isUncertain).toBe(false)
    expect(result.classId).toBe('Tomato_Early_blight')
    expect(result.cropEn).toBe('Tomato')
    expect(result.diseaseEn).toBe('Early Blight')
    expect(result.confidence).toBeGreaterThanOrEqual(93)
  })

  it('triggers uncertainty investigation when confidence is below 93%', () => {
    const logits = new Array(44).fill(-2)
    logits[35] = 3.2 // ~80% confidence, below 93% threshold

    const result = evaluatePrediction(logits)
    expect(result.isUncertain).toBe(true)
    expect(result.classId).toBe('unknown')
    expect(result.uncertaintyReasons).toContain('low-confidence')
  })

  it('rejects ambiguous / low-confidence predictions as uncertain', () => {
    // Uniform logits -> low confidence, low margin, high entropy
    const logits = new Array(44).fill(0)
    const result = evaluatePrediction(logits)

    expect(result.isUncertain).toBe(true)
    expect(result.classId).toBe('unknown')
    expect(result.uncertaintyReasons).toContain('low-confidence')
    expect(result.uncertaintyReasons).toContain('low-margin')
    expect(result.uncertaintyReasons).toContain('high-entropy')
  })

  it('applies temperature scaling before softmax', () => {
    const logits = new Array(44).fill(0)
    logits[35] = 3.0

    const uncalibrated = evaluatePrediction(logits, undefined, 1.0)
    const calibrated = evaluatePrediction(logits, undefined, 1.5)

    expect(calibrated.top1Prob).toBeLessThan(uncalibrated.top1Prob)
  })

  it('constrains predictions to the farmer-selected crop when cropFilter is set', () => {
    const logits = new Array(44).fill(-5)
    logits[16] = 8.0 // Potato_Early_blight higher than Tomato
    logits[35] = 6.0 // Tomato_Early_blight

    const result = evaluatePrediction(logits, undefined, 1.0, 'tomato')
    expect(result.classId).toBe('Tomato_Early_blight')
    expect(result.cropEn).toBe('Tomato')
  })
})
