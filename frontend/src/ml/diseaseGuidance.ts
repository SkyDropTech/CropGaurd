export interface DiseaseCareGuidance {
  titleEn: string
  titleMr: string
  stepsEn: string[]
  stepsMr: string[]
}

const FUNGAL_BLIGHT_SPOT_CARE: DiseaseCareGuidance = {
  titleEn: 'Recommended field care & prevention',
  titleMr: 'शिफारस केलेली प्राथमिक काळजी व प्रतिबंध',
  stepsEn: [
    'Remove and destroy heavily spotted lower leaves away from the field to slow spread.',
    'Avoid overhead sprinkler irrigation in the evening; water at the base of plants in the morning.',
    'Ensure good spacing and airflow between plants and remove nearby host weeds.',
    'Consult your local Krishi Vigyan Kendra (KVK) or agriculture officer before selecting any spray.',
  ],
  stepsMr: [
    'रोग पसरू नये म्हणून जास्त ठिपके असलेली खालची पाने काढून शेताबाहेर नष्ट करा.',
    'संध्याकाळी वरून पाणी फवारणे टाळा; सकाळच्या वेळी झाडाच्या मुळाशी पाणी द्या.',
    'झाडांमध्ये हवा खेळती राहील याची काळजी घ्या आणि आजूबाजूचे तण काढा.',
    'कोणत्याही फवारणीपूर्वी स्थानिक कृषी विज्ञान केंद्र (KVK) किंवा कृषी अधिकाऱ्यांचा सल्ला घ्या.',
  ],
}

const VIRAL_CARE: DiseaseCareGuidance = {
  titleEn: 'Viral disease management',
  titleMr: 'विषाणूजन्य रोग व्यवस्थापन',
  stepsEn: [
    'Isolate or carefully uproot severely curled/mottled plants to protect healthy neighbors.',
    'Control sap-sucking vectors (whiteflies/aphids) using yellow sticky traps.',
    'Wash hands and tools before touching healthy plants to avoid mechanical spread.',
    'Ask a local agriculture officer for resistant variety advice for the next cycle.',
  ],
  stepsMr: [
    'इतर निरोगी झाडांचे संरक्षण करण्यासाठी तीव्र प्रादुर्भाव झालेली झाडे वेगळी करा किंवा काढून टाका.',
    'रस शोषणाऱ्या किडी (पांढरी माशी/मावा) नियंत्रणासाठी शेतात पिवळे चिकट सापळे लावा.',
    'निरोगी झाडांना हात लावण्यापूर्वी हात आणि अवजारे स्वच्छ धुवा.',
    'पुढील हंगामासाठी रोगप्रतिकारक वाणांबद्दल कृषी अधिकाऱ्यांचा सल्ला घ्या.',
  ],
}

const MITE_BACTERIAL_CARE: DiseaseCareGuidance = {
  titleEn: 'Pest & bacterial spot care',
  titleMr: 'कीड व जिवाणूजन्य रोग काळजी',
  stepsEn: [
    'Prune heavily infested leaves and inspect the underside of leaves for mites or lesions.',
    'Avoid working in the field when foliage is wet to prevent bacterial spread.',
    'Keep field borders weed-free and maintain balanced irrigation.',
    'Verify targeted treatment with a local agriculture expert before spraying.',
  ],
  stepsMr: [
    'तीव्र प्रादुर्भाव झालेली पाने काढा आणि पानांच्या खालच्या बाजूची तपासणी करा.',
    'पाने ओली असताना शेतात काम करणे टाळा, जेणेकरून जिवाणू पसरणार नाहीत.',
    'शेताचे बांध तणमुक्त ठेवा आणि संतुलित पाणी व्यवस्थापन करा.',
    'औषध फवारणीपूर्वी स्थानिक कृषी तज्ज्ञांकडून खात्री करून घ्या.',
  ],
}

const HEALTHY_CARE: DiseaseCareGuidance = {
  titleEn: 'Crop looks healthy',
  titleMr: 'पीक निरोगी दिसत आहे',
  stepsEn: [
    'No visible disease symptoms were detected on this leaf.',
    'Continue regular morning field scouting and balanced watering.',
    'Keep the field free of weeds and monitor lower leaves weekly.',
  ],
  stepsMr: [
    'या पानावर सध्या कोणतीही रोगाची लक्षणे आढळली नाहीत.',
    'नियमित सकाळची पाहणी आणि संतुलित पाणी व्यवस्थापन सुरू ठेवा.',
    'शेत तणमुक्त ठेवा आणि आठवड्यातून एकदा खालच्या पानांची तपासणी करा.',
  ],
}

const UNCERTAIN_CARE: DiseaseCareGuidance = {
  titleEn: 'Expert confirmation needed',
  titleMr: 'तज्ज्ञांची खात्री आवश्यक',
  stepsEn: [
    'Retake a sharp close-up photo of a single leaf in natural daylight against a plain background.',
    'Use the CropGuard Assistant below to log symptoms for an agriculture expert.',
    'Do not apply chemical sprays until an expert confirms the cause.',
  ],
  stepsMr: [
    'नैसर्गिक प्रकाशात एका पानाचा स्पष्ट व जवळून फोटो पुन्हा घ्या.',
    'कृषी तज्ज्ञांकडे केस पाठवण्यासाठी खालील CropGuard सहाय्यक वापरा.',
    'तज्ज्ञांच्या खात्रीशिवाय कोणतेही रासायनिक औषध फवारू नका.',
  ],
}

export function getDiseaseCareGuidance(classId?: string, isUncertain?: boolean): DiseaseCareGuidance {
  if (isUncertain || !classId || classId === 'unknown') {
    return UNCERTAIN_CARE
  }
  const lower = classId.toLowerCase()
  if (lower.endsWith('_healthy') || lower.endsWith('_healthy_leaf')) {
    return HEALTHY_CARE
  }
  if (lower.includes('virus') || lower.includes('grassy_shoot') || lower.includes('yellow_leaf')) {
    return VIRAL_CARE
  }
  if (
    lower.includes('spider_mites') ||
    lower.includes('bacterial') ||
    lower.includes('xamthomonas') ||
    lower.includes('ectomyelois')
  ) {
    return MITE_BACTERIAL_CARE
  }
  return FUNGAL_BLIGHT_SPOT_CARE
}
