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
  { index: 0, id: 'Banana_healthy', cropEn: 'Banana', cropMr: 'केळी', diseaseEn: 'Healthy', diseaseMr: 'निरोगी पीक', healthy: true },
  { index: 1, id: 'Banana_segatoka', cropEn: 'Banana', cropMr: 'केळी', diseaseEn: 'Sigatoka Leaf Spot', diseaseMr: 'सिगाटोका पानांवरील ठिपके', healthy: false },
  { index: 2, id: 'Banana_xamthomonas', cropEn: 'Banana', cropMr: 'केळी', diseaseEn: 'Xanthomonas Wilt', diseaseMr: 'झँथोमोनास मर रोग', healthy: false },
  { index: 3, id: 'Cotton_Alternaria_Leaf', cropEn: 'Cotton', cropMr: 'कापूस', diseaseEn: 'Alternaria Leaf Spot', diseaseMr: 'अल्टरनेरिया पानांवरील ठिपके', healthy: false },
  { index: 4, id: 'Cotton_Bacterial_Blight', cropEn: 'Cotton', cropMr: 'कापूस', diseaseEn: 'Bacterial Blight', diseaseMr: 'जिवाणूजन्य करपा', healthy: false },
  { index: 5, id: 'Cotton_Fusarium_Wilt', cropEn: 'Cotton', cropMr: 'कापूस', diseaseEn: 'Fusarium Wilt', diseaseMr: 'फ्युझारियम मर रोग', healthy: false },
  { index: 6, id: 'Cotton_Healthy_Leaf', cropEn: 'Cotton', cropMr: 'कापूस', diseaseEn: 'Healthy', diseaseMr: 'निरोगी पीक', healthy: true },
  { index: 7, id: 'Cotton_Verticillium_Wilt', cropEn: 'Cotton', cropMr: 'कापूस', diseaseEn: 'Verticillium Wilt', diseaseMr: 'व्हर्टिसिलियम मर रोग', healthy: false },
  { index: 8, id: 'Onion_Iris_yellow_virus', cropEn: 'Onion', cropMr: 'कांदा', diseaseEn: 'Iris Yellow Spot Virus', diseaseMr: 'पिवळा ठिपका विषाणू', healthy: false },
  { index: 9, id: 'Onion_Stemphylium_leaf_blight_and_collectrichum_leaf_blight', cropEn: 'Onion', cropMr: 'कांदा', diseaseEn: 'Stemphylium / Colletotrichum Blight', diseaseMr: 'स्टेम्फिलियम / करपा रोग', healthy: false },
  { index: 10, id: 'Onion_healthy', cropEn: 'Onion', cropMr: 'कांदा', diseaseEn: 'Healthy', diseaseMr: 'निरोगी पीक', healthy: true },
  { index: 11, id: 'Onion_purple_blotch', cropEn: 'Onion', cropMr: 'कांदा', diseaseEn: 'Purple Blotch', diseaseMr: 'जांभळा करपा', healthy: false },
  { index: 12, id: 'Pomegranate_Colletotrichum_spp', cropEn: 'Pomegranate', cropMr: 'डाळिंब', diseaseEn: 'Anthracnose (Colletotrichum)', diseaseMr: 'अँथ्रॅकनोज (फळ व पान ठिपके)', healthy: false },
  { index: 13, id: 'Pomegranate_Ectomyelois_ceratoniae', cropEn: 'Pomegranate', cropMr: 'डाळिंब', diseaseEn: 'Fruit Borer Damage', diseaseMr: 'फळ पोखरणारी अळी', healthy: false },
  { index: 14, id: 'Pomegranate_Healthy', cropEn: 'Pomegranate', cropMr: 'डाळिंब', diseaseEn: 'Healthy', diseaseMr: 'निरोगी पीक', healthy: true },
  { index: 15, id: 'Pomegranate_Sunburn', cropEn: 'Pomegranate', cropMr: 'डाळिंब', diseaseEn: 'Sunburn / Sunscald', diseaseMr: 'सूर्यकिरणांमुळे जळणे (सनबर्न)', healthy: false },
  { index: 16, id: 'Potato_Early_blight', cropEn: 'Potato', cropMr: 'बटाटा', diseaseEn: 'Early Blight', diseaseMr: 'अर्ली ब्लाइट', healthy: false },
  { index: 17, id: 'Potato_Late_blight', cropEn: 'Potato', cropMr: 'बटाटा', diseaseEn: 'Late Blight', diseaseMr: 'लेट ब्लाइट', healthy: false },
  { index: 18, id: 'Potato_healthy', cropEn: 'Potato', cropMr: 'बटाटा', diseaseEn: 'Healthy', diseaseMr: 'निरोगी पीक', healthy: true },
  { index: 19, id: 'Soybean_Bacterial_blight', cropEn: 'Soybean', cropMr: 'सोयाबीन', diseaseEn: 'Bacterial Blight', diseaseMr: 'जिवाणूजन्य करपा', healthy: false },
  { index: 20, id: 'Soybean_Frogeye', cropEn: 'Soybean', cropMr: 'सोयाबीन', diseaseEn: 'Frogeye Leaf Spot', diseaseMr: 'फ्रॉगआय पानांवरील ठिपके', healthy: false },
  { index: 21, id: 'Soybean_Healthy', cropEn: 'Soybean', cropMr: 'सोयाबीन', diseaseEn: 'Healthy', diseaseMr: 'निरोगी पीक', healthy: true },
  { index: 22, id: 'Soybean_Soyabean_rust', cropEn: 'Soybean', cropMr: 'सोयाबीन', diseaseEn: 'Soybean Rust', diseaseMr: 'सोयाबीन तांबेरा', healthy: false },
  { index: 23, id: 'Sugarcane_Banded_Chlorosis', cropEn: 'Sugarcane', cropMr: 'ऊस', diseaseEn: 'Banded Chlorosis', diseaseMr: 'पट्टेदार पिवळेपणा', healthy: false },
  { index: 24, id: 'Sugarcane_BrownRust', cropEn: 'Sugarcane', cropMr: 'ऊस', diseaseEn: 'Brown Rust', diseaseMr: 'तपकिरी तांबेरा', healthy: false },
  { index: 25, id: 'Sugarcane_Brown_Spot', cropEn: 'Sugarcane', cropMr: 'ऊस', diseaseEn: 'Brown Spot', diseaseMr: 'तपकिरी ठिपके', healthy: false },
  { index: 26, id: 'Sugarcane_Dried', cropEn: 'Sugarcane', cropMr: 'ऊस', diseaseEn: 'Dried / Leaf Scorch', diseaseMr: 'पाने सुकणे', healthy: false },
  { index: 27, id: 'Sugarcane_Grassy_shoot', cropEn: 'Sugarcane', cropMr: 'ऊस', diseaseEn: 'Grassy Shoot', diseaseMr: 'गवताळ वाढ (ग्रासी शूट)', healthy: false },
  { index: 28, id: 'Sugarcane_Healthy', cropEn: 'Sugarcane', cropMr: 'ऊस', diseaseEn: 'Healthy', diseaseMr: 'निरोगी पीक', healthy: true },
  { index: 29, id: 'Sugarcane_Pokkah_Boeng', cropEn: 'Sugarcane', cropMr: 'ऊस', diseaseEn: 'Pokkah Boeng', diseaseMr: 'पोक्का बोईंग', healthy: false },
  { index: 30, id: 'Sugarcane_Sett_Rot', cropEn: 'Sugarcane', cropMr: 'ऊस', diseaseEn: 'Sett Rot / Red Rot', diseaseMr: 'लाल कुजवा (सेट रॉट)', healthy: false },
  { index: 31, id: 'Sugarcane_Smut', cropEn: 'Sugarcane', cropMr: 'ऊस', diseaseEn: 'Sugarcane Smut', diseaseMr: 'काणी रोग (स्मट)', healthy: false },
  { index: 32, id: 'Sugarcane_Viral_Disease', cropEn: 'Sugarcane', cropMr: 'ऊस', diseaseEn: 'Viral Disease', diseaseMr: 'विषाणूजन्य रोग', healthy: false },
  { index: 33, id: 'Sugarcane_Yellow_Leaf', cropEn: 'Sugarcane', cropMr: 'ऊस', diseaseEn: 'Yellow Leaf Disease', diseaseMr: 'पिवळे पान रोग', healthy: false },
  { index: 34, id: 'Tomato_Bacterial_spot', cropEn: 'Tomato', cropMr: 'टोमॅटो', diseaseEn: 'Bacterial Spot', diseaseMr: 'जिवाणूजन्य ठिपके', healthy: false },
  { index: 35, id: 'Tomato_Early_blight', cropEn: 'Tomato', cropMr: 'टोमॅटो', diseaseEn: 'Early Blight', diseaseMr: 'अर्ली ब्लाइट', healthy: false },
  { index: 36, id: 'Tomato_Late_blight', cropEn: 'Tomato', cropMr: 'टोमॅटो', diseaseEn: 'Late Blight', diseaseMr: 'लेट ब्लाइट', healthy: false },
  { index: 37, id: 'Tomato_Leaf_Mold', cropEn: 'Tomato', cropMr: 'टोमॅटो', diseaseEn: 'Leaf Mold', diseaseMr: 'पानावरील बुरशी (लीफ मोल्ड)', healthy: false },
  { index: 38, id: 'Tomato_Septoria_leaf_spot', cropEn: 'Tomato', cropMr: 'टोमॅटो', diseaseEn: 'Septoria Leaf Spot', diseaseMr: 'सेप्टोरिया पानांवरील ठिपके', healthy: false },
  { index: 39, id: 'Tomato_Spider_mites_Two_spotted_spider_mite', cropEn: 'Tomato', cropMr: 'टोमॅटो', diseaseEn: 'Two-Spotted Spider Mite', diseaseMr: 'कोळी (स्पायडर माइट)', healthy: false },
  { index: 40, id: 'Tomato_Target_Spot', cropEn: 'Tomato', cropMr: 'टोमॅटो', diseaseEn: 'Target Spot', diseaseMr: 'टार्गेट स्पॉट', healthy: false },
  { index: 41, id: 'Tomato_Tomato_Yellow_Leaf_Curl_Virus', cropEn: 'Tomato', cropMr: 'टोमॅटो', diseaseEn: 'Yellow Leaf Curl Virus', diseaseMr: 'पिवळा पानमुरगळ विषाणू', healthy: false },
  { index: 42, id: 'Tomato_Tomato_mosaic_virus', cropEn: 'Tomato', cropMr: 'टोमॅटो', diseaseEn: 'Tomato Mosaic Virus', diseaseMr: 'मोझॅक विषाणू', healthy: false },
  { index: 43, id: 'Tomato_healthy', cropEn: 'Tomato', cropMr: 'टोमॅटो', diseaseEn: 'Healthy', diseaseMr: 'निरोगी पीक', healthy: true },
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
