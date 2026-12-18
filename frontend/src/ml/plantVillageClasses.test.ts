import { describe, expect, it } from 'vitest'
import {
  getCanonicalDiseaseLabel,
  isValidClassId,
  PLANT_VILLAGE_CLASSES,
  UNKNOWN_CLASS_ID,
} from './plantVillageClasses.ts'

describe('plantVillageClasses single source of truth', () => {
  it('maps every one of the 21 PlantVillage class_ids and unknown to a unique canonical label', () => {
    expect(PLANT_VILLAGE_CLASSES).toHaveLength(21)

    for (const entry of PLANT_VILLAGE_CLASSES) {
      expect(isValidClassId(entry.id)).toBe(true)
      expect(getCanonicalDiseaseLabel(entry.id)).toBe(entry.diseaseEn)
    }

    expect(isValidClassId(UNKNOWN_CLASS_ID)).toBe(true)
    expect(getCanonicalDiseaseLabel(UNKNOWN_CLASS_ID)).toBe('Uncertain / Unknown condition')

    expect(isValidClassId('Early Blight')).toBe(false)
    expect(isValidClassId('')).toBe(false)
    expect(getCanonicalDiseaseLabel('Early Blight')).toBeNull()
  })
})
