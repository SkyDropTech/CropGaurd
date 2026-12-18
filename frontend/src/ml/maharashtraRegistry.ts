export interface MaharashtraCrop {
  id: string
  nameEn: string
  nameMr: string
  modelSupported: boolean
}

export const MAHARASHTRA_CROPS: MaharashtraCrop[] = [
  { id: 'tomato', nameEn: 'Tomato', nameMr: 'टोमॅटो', modelSupported: true },
  { id: 'potato', nameEn: 'Potato', nameMr: 'बटाटा', modelSupported: true },
  { id: 'bell_pepper', nameEn: 'Bell Pepper', nameMr: 'ढोबळी मिरची', modelSupported: false },
  { id: 'maize', nameEn: 'Maize / Corn', nameMr: 'मका', modelSupported: true },
  { id: 'grape', nameEn: 'Grape', nameMr: 'द्राक्षे', modelSupported: true },
  { id: 'soybean', nameEn: 'Soybean', nameMr: 'सोयाबीन', modelSupported: false },
  { id: 'cotton', nameEn: 'Cotton', nameMr: 'कापूस', modelSupported: false },
  { id: 'onion', nameEn: 'Onion', nameMr: 'कांदा', modelSupported: false },
  { id: 'chilli', nameEn: 'Chilli', nameMr: 'मिरची', modelSupported: false },
  { id: 'sugarcane', nameEn: 'Sugarcane', nameMr: 'ऊस', modelSupported: false },
  { id: 'pomegranate', nameEn: 'Pomegranate', nameMr: 'डाळिंब', modelSupported: false },
  { id: 'tur', nameEn: 'Pigeonpea (Tur)', nameMr: 'तूर', modelSupported: false },
  { id: 'gram', nameEn: 'Chickpea (Harbhara)', nameMr: 'हरभरा', modelSupported: false },
  { id: 'other', nameEn: 'Other Crop', nameMr: 'इतर पीक', modelSupported: false },
]

export function getMaharashtraCrop(cropId: string): MaharashtraCrop | undefined {
  return MAHARASHTRA_CROPS.find((crop) => crop.id === cropId)
}
