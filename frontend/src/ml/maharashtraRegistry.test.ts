import { describe, expect, it } from 'vitest'
import { getMaharashtraCrop, MAHARASHTRA_CROPS } from './maharashtraRegistry.ts'

describe('Maharashtra crop registry (8 target crops)', () => {
  it('marks all 8 target crops as model-supported and other plants as unsupported', () => {
    const tomato = getMaharashtraCrop('tomato')
    const soybean = getMaharashtraCrop('soybean')
    const cotton = getMaharashtraCrop('cotton')
    const banana = getMaharashtraCrop('banana')
    const other = getMaharashtraCrop('other')

    expect(tomato?.modelSupported).toBe(true)
    expect(soybean?.modelSupported).toBe(true)
    expect(cotton?.modelSupported).toBe(true)
    expect(banana?.modelSupported).toBe(true)
    expect(other?.modelSupported).toBe(false)
    expect(MAHARASHTRA_CROPS.filter((c) => c.modelSupported)).toHaveLength(8)
  })
})
