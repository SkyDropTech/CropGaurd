import { describe, expect, it } from 'vitest'
import { getMaharashtraCrop, MAHARASHTRA_CROPS } from './maharashtraRegistry.ts'

describe('Maharashtra crop registry', () => {
  it('separates 21-class model-supported crops from field-intake crops', () => {
    const tomato = getMaharashtraCrop('tomato')
    const soybean = getMaharashtraCrop('soybean')
    const cotton = getMaharashtraCrop('cotton')

    expect(tomato?.modelSupported).toBe(true)
    expect(soybean?.modelSupported).toBe(false)
    expect(cotton?.modelSupported).toBe(false)
    expect(MAHARASHTRA_CROPS.length).toBeGreaterThanOrEqual(10)
  })
})
