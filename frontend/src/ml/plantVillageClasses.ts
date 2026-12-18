export interface PlantVillageClass {
  index: number
  id: string
  cropEn: string
  cropMr: string
  diseaseEn: string
  diseaseMr: string
  healthy: boolean
}

export const PLANT_VILLAGE_CLASSES: PlantVillageClass[] = [
  { index: 0, id: 'Corn_maize_Cercospora_leaf_spot_Gray_leaf_spot', cropEn: 'Maize / Corn', cropMr: 'मका', diseaseEn: 'Gray Leaf Spot', diseaseMr: 'करपा (ग्रे लीफ स्पॉट)', healthy: false },
  { index: 1, id: 'Corn_maize_Common_rust', cropEn: 'Maize / Corn', cropMr: 'मका', diseaseEn: 'Common Rust', diseaseMr: 'तांबेरा', healthy: false },
  { index: 2, id: 'Corn_maize_Northern_Leaf_Blight', cropEn: 'Maize / Corn', cropMr: 'मका', diseaseEn: 'Northern Leaf Blight', diseaseMr: 'पानावरील करपा', healthy: false },
  { index: 3, id: 'Corn_maize_healthy', cropEn: 'Maize / Corn', cropMr: 'मका', diseaseEn: 'Healthy', diseaseMr: 'निरोगी पीक', healthy: true },
  { index: 4, id: 'Grape_Black_rot', cropEn: 'Grape', cropMr: 'द्राक्षे', diseaseEn: 'Black Rot', diseaseMr: 'काळा कुजवा (ब्लॅक रॉट)', healthy: false },
  { index: 5, id: 'Grape_Esca_Black_Measles', cropEn: 'Grape', cropMr: 'द्राक्षे', diseaseEn: 'Esca (Black Measles)', diseaseMr: 'एस्का (काळे डाग)', healthy: false },
  { index: 6, id: 'Grape_Leaf_blight_Isariopsis_Leaf_Spot', cropEn: 'Grape', cropMr: 'द्राक्षे', diseaseEn: 'Leaf Blight (Isariopsis)', diseaseMr: 'पानावरील करपा', healthy: false },
  { index: 7, id: 'Grape_healthy', cropEn: 'Grape', cropMr: 'द्राक्षे', diseaseEn: 'Healthy', diseaseMr: 'निरोगी पीक', healthy: true },
  { index: 8, id: 'Potato_Early_blight', cropEn: 'Potato', cropMr: 'बटाटा', diseaseEn: 'Early Blight', diseaseMr: 'अर्ली ब्लाइट', healthy: false },
  { index: 9, id: 'Potato_Late_blight', cropEn: 'Potato', cropMr: 'बटाटा', diseaseEn: 'Late Blight', diseaseMr: 'लेट ब्लाइट', healthy: false },
  { index: 10, id: 'Potato_healthy', cropEn: 'Potato', cropMr: 'बटाटा', diseaseEn: 'Healthy', diseaseMr: 'निरोगी पीक', healthy: true },
  { index: 11, id: 'Tomato_Bacterial_spot', cropEn: 'Tomato', cropMr: 'टोमॅटो', diseaseEn: 'Bacterial Spot', diseaseMr: 'जिवाणूजन्य ठिपके', healthy: false },
  { index: 12, id: 'Tomato_Early_blight', cropEn: 'Tomato', cropMr: 'टोमॅटो', diseaseEn: 'Early Blight', diseaseMr: 'अर्ली ब्लाइट', healthy: false },
  { index: 13, id: 'Tomato_Late_blight', cropEn: 'Tomato', cropMr: 'टोमॅटो', diseaseEn: 'Late Blight', diseaseMr: 'लेट ब्लाइट', healthy: false },
  { index: 14, id: 'Tomato_Leaf_Mold', cropEn: 'Tomato', cropMr: 'टोमॅटो', diseaseEn: 'Leaf Mold', diseaseMr: 'पानावरील बुरशी (लीफ मोल्ड)', healthy: false },
  { index: 15, id: 'Tomato_Septoria_leaf_spot', cropEn: 'Tomato', cropMr: 'टोमॅटो', diseaseEn: 'Septoria Leaf Spot', diseaseMr: 'सेप्टोरिया पानांवरील ठिपके', healthy: false },
  { index: 16, id: 'Tomato_Spider_mites_Two_spotted_spider_mite', cropEn: 'Tomato', cropMr: 'टोमॅटो', diseaseEn: 'Two-Spotted Spider Mite', diseaseMr: 'कोळी (स्पायडर माइट)', healthy: false },
  { index: 17, id: 'Tomato_Target_Spot', cropEn: 'Tomato', cropMr: 'टोमॅटो', diseaseEn: 'Target Spot', diseaseMr: 'टार्गेट स्पॉट', healthy: false },
  { index: 18, id: 'Tomato_Tomato_Yellow_Leaf_Curl_Virus', cropEn: 'Tomato', cropMr: 'टोमॅटो', diseaseEn: 'Yellow Leaf Curl Virus', diseaseMr: 'पिवळा पानमुरगळ विषाणू', healthy: false },
  { index: 19, id: 'Tomato_Tomato_mosaic_virus', cropEn: 'Tomato', cropMr: 'टोमॅटो', diseaseEn: 'Tomato Mosaic Virus', diseaseMr: 'मोझॅक विषाणू', healthy: false },
  { index: 20, id: 'Tomato_healthy', cropEn: 'Tomato', cropMr: 'टोमॅटो', diseaseEn: 'Healthy', diseaseMr: 'निरोगी पीक', healthy: true },
]

export const UNKNOWN_CLASS_ID = 'unknown'

const CLASS_BY_ID = new Map(PLANT_VILLAGE_CLASSES.map((entry) => [entry.id, entry]))

export function getClassById(id: string): PlantVillageClass | undefined {
  return CLASS_BY_ID.get(id)
}

export function isValidClassId(id: string | undefined | null): id is string {
  if (!id) return false
  return id === UNKNOWN_CLASS_ID || CLASS_BY_ID.has(id)
}

export function getCanonicalDiseaseLabel(classId: string | undefined | null): string | null {
  if (!classId) return null
  if (classId === UNKNOWN_CLASS_ID) return 'Uncertain / Unknown condition'
  return CLASS_BY_ID.get(classId)?.diseaseEn ?? null
}
