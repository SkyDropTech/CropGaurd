export interface MaharashtraCrop {
  id: string
  nameEn: string
  nameMr: string
  modelSupported: boolean
}

export const MAHARASHTRA_CROPS: MaharashtraCrop[] = [
  { id: 'tomato', nameEn: 'Tomato', nameMr: 'टोमॅटो', modelSupported: true },
  { id: 'potato', nameEn: 'Potato', nameMr: 'बटाटा', modelSupported: true },
  { id: 'banana', nameEn: 'Banana', nameMr: 'केळी', modelSupported: true },
  { id: 'soybean', nameEn: 'Soybean', nameMr: 'सोयाबीन', modelSupported: true },
  { id: 'cotton', nameEn: 'Cotton', nameMr: 'कापूस', modelSupported: true },
  { id: 'onion', nameEn: 'Onion', nameMr: 'कांदा', modelSupported: true },
  { id: 'sugarcane', nameEn: 'Sugarcane', nameMr: 'ऊस', modelSupported: true },
  { id: 'pomegranate', nameEn: 'Pomegranate', nameMr: 'डाळिंब', modelSupported: true },
  { id: 'other', nameEn: 'Unsupported / Other Plant', nameMr: 'इतर पीक (मॉडेलबाहेर)', modelSupported: false },
]

export function getMaharashtraCrop(cropId: string): MaharashtraCrop | undefined {
  return MAHARASHTRA_CROPS.find((crop) => crop.id === cropId)
}
