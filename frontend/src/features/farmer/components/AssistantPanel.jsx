import { useEffect, useMemo, useRef, useState } from 'react'
import {
  Camera,
  Check,
  CheckCircle2,
  Edit3,
  Mic,
  MicOff,
  Pause,
  Play,
  RotateCcw,
  Send,
  ShieldAlert,
  SkipForward,
  Sparkles,
  Volume2,
  X,
} from 'lucide-react'
import {
  isSttSupported,
  isTtsSupported,
  pauseSpeaking,
  resumeSpeaking,
  speakText,
  startListening,
  stopSpeaking,
  unlockAudio,
} from '../services/voiceService.ts'
import {
  getFarmerJwt,
  saveInvestigationOffline,
  storeInvestigationBlob,
} from '../../../services/sync/investigationSync.ts'
import { createIdempotencyKey } from '../../../services/sync/syncQueue.ts'

const API_BASE =
  (typeof import.meta !== 'undefined' && import.meta.env?.VITE_API_BASE_URL) ||
  'http://127.0.0.1:8000/api/v1'

const SAATHI_LANG_KEY = 'cropguard-saathi-language'

const PHOTO_PURPOSES = [
  { id: 'close_up_leaf', mr: 'पानाचा जवळून फोटो', hi: 'पत्ते की नज़दीकी फोटो', en: 'Close-up of affected leaf' },
  { id: 'entire_plant', mr: 'संपूर्ण झाडाचा फोटो', hi: 'पूरे पौधे की फोटो', en: 'Entire plant' },
  { id: 'leaf_underside', mr: 'पानाची खालची बाजू', hi: 'पत्ते का निचला हिस्सा', en: 'Underside of leaf' },
  { id: 'another_plant', mr: 'दुसऱ्या बाधित झाडाचा फोटो', hi: 'दूसरे प्रभावित पौधे की फोटो', en: 'Another affected plant' },
  { id: 'field_distribution', mr: 'शेतातील प्रसाराचा फोटो', hi: 'खेत में फैलाव की फोटो', en: 'Field distribution' },
]

const VISUAL_CHOICES = {
  symptoms_summary: {
    en: [
      { icon: '🟡', label: 'Yellow leaves', value: 'Yellow leaves' },
      { icon: '🟤', label: 'Brown spots', value: 'Brown spots' },
      { icon: '⚫', label: 'Black spots', value: 'Black spots' },
      { icon: '🌀', label: 'Curling leaves', value: 'Curling leaves' },
      { icon: '🍂', label: 'Drying leaves', value: 'Drying leaves' },
      { icon: '🕳️', label: 'Holes in leaves', value: 'Holes in leaves' },
      { icon: '🔍', label: 'Other symptoms', value: 'Other visible symptoms' },
    ],
    hi: [
      { icon: '🟡', label: 'पीले पत्ते', value: 'पीले पत्ते' },
      { icon: '🟤', label: 'भूरे धब्बे', value: 'भूरे धब्बे' },
      { icon: '⚫', label: 'काले धब्बे', value: 'काले धब्बे' },
      { icon: '🌀', label: 'मुड़ते पत्ते', value: 'पत्ते मुड़ रहे हैं' },
      { icon: '🍂', label: 'सूखते पत्ते', value: 'पत्ते सूख रहे हैं' },
      { icon: '🕳️', label: 'पत्तों में छेद', value: 'पत्तों में छेद' },
      { icon: '🔍', label: 'अन्य लक्षण', value: 'अन्य लक्षण' },
    ],
    mr: [
      { icon: '🟡', label: 'पिवळी पाने', value: 'पाने पिवळी पडत आहेत' },
      { icon: '🟤', label: 'तपकिरी डाग', value: 'पानांवर तपकिरी डाग' },
      { icon: '⚫', label: 'काळे ठिपके', value: 'पानांवर काळे ठिपके' },
      { icon: '🌀', label: 'पाने वळणे', value: 'पाने वळत आहेत' },
      { icon: '🍂', label: 'पाने वाळणे', value: 'पाने वाळत आहेत' },
      { icon: '🕳️', label: 'पानांना छिद्रे', value: 'पानांवर छिद्रे पडली आहेत' },
      { icon: '🔍', label: 'इतर लक्षणे', value: 'इतर लक्षणे दिसत आहेत' },
    ],
  },
  symptom_location: {
    en: [
      { icon: '📐', label: 'Near the edges', value: 'Mostly around the edges' },
      { icon: '🍃', label: 'Throughout leaf', value: 'Throughout the leaf' },
      { icon: '🔄', label: 'Leaf underside', value: 'Underside of leaves' },
      { icon: '🌱', label: 'New leaves', value: 'Mostly on new leaves' },
      { icon: '🌿', label: 'Old leaves', value: 'Mostly on old leaves' },
    ],
    hi: [
      { icon: '📐', label: 'किनारों के पास', value: 'मुख्यतः किनारों के पास' },
      { icon: '🍃', label: 'पूरे पत्ते पर', value: 'पूरे पत्ते पर' },
      { icon: '🔄', label: 'पत्ते के नीचे', value: 'पत्ते के निचले हिस्से में' },
      { icon: '🌱', label: 'नई पत्तियां', value: 'नई पत्तियों पर' },
      { icon: '🌿', label: 'पुरानी पत्तियां', value: 'पुरानी पत्तियों पर' },
    ],
    mr: [
      { icon: '📐', label: 'पानांच्या कडांवर', value: 'मुख्यतः कडांवर' },
      { icon: '🍃', label: 'संपूर्ण पानावर', value: 'संपूर्ण पानावर' },
      { icon: '🔄', label: 'पानाच्या खाली', value: 'पानाच्या खालच्या बाजूला' },
      { icon: '🌱', label: 'नवीन पानांवर', value: 'नवीन पानांवर' },
      { icon: '🌿', label: 'जुन्या पानांवर', value: 'जुन्या पानांवर' },
    ],
  },
  symptom_progression: {
    en: [
      { icon: '🍂', label: 'Edges are drying', value: 'The edges are drying' },
      { icon: '🥀', label: 'Whole leaf drying', value: 'Entire leaf is drying' },
      { icon: '🎨', label: 'Only colour change', value: 'Only colour is changing' },
      { icon: '📈', label: 'Spreading fast', value: 'Spreading to nearby leaves' },
    ],
    hi: [
      { icon: '🍂', label: 'किनारे सूख रहे हैं', value: 'किनारे सूख रहे हैं' },
      { icon: '🥀', label: 'पूरा पत्ता सूख रहा है', value: 'पूरा पत्ता सूख रहा है' },
      { icon: '🎨', label: 'सिर्फ रंग बदला है', value: 'सिर्फ रंग बदल रहा है' },
      { icon: '📈', label: 'तेज़ी से फैल रहा है', value: 'अन्य पत्तों में फैल रहा है' },
    ],
    mr: [
      { icon: '🍂', label: 'कडा वाळत आहेत', value: 'कडा वाळत आहेत' },
      { icon: '🥀', label: 'संपूर्ण पान वाळते', value: 'संपूर्ण पान वाळत आहे' },
      { icon: '🎨', label: 'फक्त रंग बदलला', value: 'फक्त रंग बदलत आहे' },
      { icon: '📈', label: 'वेगाने पसरत आहे', value: 'इतर पानांवर पसरत आहे' },
    ],
  },
  affected_plants_count: {
    en: [
      { icon: '🌱', label: 'One plant', value: 'One plant' },
      { icon: '🌿', label: '2–5 plants', value: '2–5 plants' },
      { icon: '🪴', label: '6–20 plants', value: '6–20 plants' },
      { icon: '🌾', label: 'More than 20 plants', value: 'More than 20 plants' },
      { icon: '🏞️', label: 'Most of my field', value: 'Most of my field' },
    ],
    hi: [
      { icon: '🌱', label: 'एक पौधा', value: 'एक पौधा' },
      { icon: '🌿', label: '2–5 पौधे', value: '2–5 पौधे' },
      { icon: '🪴', label: '6–20 पौधे', value: '6–20 पौधे' },
      { icon: '🌾', label: '20 से अधिक पौधे', value: '20 से अधिक पौधे' },
      { icon: '🏞️', label: 'लगभग पूरा खेत', value: 'लगभग पूरा खेत' },
    ],
    mr: [
      { icon: '🌱', label: 'एक झाड', value: 'एक झाड' },
      { icon: '🌿', label: '२–५ झाडे', value: '२–५ झाडे' },
      { icon: '🪴', label: '६–२० झाडे', value: '६–२० झाडे' },
      { icon: '🌾', label: '२० पेक्षा जास्त झाडे', value: '२० पेक्षा जास्त झाडे' },
      { icon: '🏞️', label: 'जवळजवळ संपूर्ण शेत', value: 'जवळजवळ संपूर्ण शेत' },
    ],
  },
  field_spread: {
    en: [
      { icon: '📍', label: 'One section / patch', value: 'One section / patch' },
      { icon: '🔀', label: 'Scattered in spots', value: 'Scattered in spots' },
      { icon: '🌾', label: 'Entire field', value: 'Entire field' },
      { icon: '🚧', label: 'Near field border', value: 'Near field border' },
    ],
    hi: [
      { icon: '📍', label: 'एक हिस्से में पास-पास', value: 'एक हिस्से में पास-पास' },
      { icon: '🔀', label: 'जगह-जगह बिखरे', value: 'जगह-जगह बिखरे हुए' },
      { icon: '🌾', label: 'पूरे खेत में', value: 'पूरे खेत में' },
      { icon: '🚧', label: 'खेत के किनारे', value: 'खेत के किनारे' },
    ],
    mr: [
      { icon: '📍', label: 'एकाच भागात', value: 'एकाच भागात जवळजवळ' },
      { icon: '🔀', label: 'ठिकठिकाणी विखुरलेले', value: 'ठिकठिकाणी विखुरलेली' },
      { icon: '🌾', label: 'संपूर्ण शेतात', value: 'संपूर्ण शेतात' },
      { icon: '🚧', label: 'बांधाजवळ', value: 'बांधाजवळ' },
    ],
  },
  symptom_timeline: {
    en: [
      { icon: '⚡', label: '2–3 days ago (sudden)', value: '2–3 days ago (suddenly)' },
      { icon: '📅', label: 'About 1 week ago', value: 'About 1 week ago (gradually)' },
      { icon: '🗓️', label: '2+ weeks ago', value: 'More than 2 weeks ago' },
      { icon: '📈', label: 'Getting worse daily', value: 'Getting worse daily' },
    ],
    hi: [
      { icon: '⚡', label: '2–3 दिन पहले (अचानक)', value: '2–3 दिन पहले (अचानक)' },
      { icon: '📅', label: 'लगभग 1 सप्ताह पहले', value: 'लगभग 1 सप्ताह पहले' },
      { icon: '🗓️', label: '2 सप्ताह से अधिक', value: '2 सप्ताह से अधिक' },
      { icon: '📈', label: 'रोज़ बढ़ रहे हैं', value: 'रोज़ बढ़ रहे हैं' },
    ],
    mr: [
      { icon: '⚡', label: '२–३ दिवसांपूर्वी (अचानक)', value: '२–३ दिवसांपूर्वी (अचानक)' },
      { icon: '📅', label: 'सुमारे १ आठवड्यापूर्वी', value: 'सुमारे १ आठवड्यापूर्वी' },
      { icon: '🗓️', label: '२ आठवड्यांपेक्षा जास्त', value: '२ आठवड्यांपेक्षा जास्त' },
      { icon: '📈', label: 'दररोज वाढत आहेत', value: 'दररोज वाढत आहेत' },
    ],
  },
  growth_stage: {
    en: [
      { icon: '🌱', label: 'Seedling / young', value: 'Seedling / vegetative' },
      { icon: '🌸', label: 'Flowering', value: 'Flowering' },
      { icon: '🍅', label: 'Fruiting / pod stage', value: 'Fruiting / pod stage' },
      { icon: '🌾', label: 'Harvesting stage', value: 'Harvesting stage' },
    ],
    hi: [
      { icon: '🌱', label: 'शुरुआती अवस्था', value: 'शुरुआती अवस्था' },
      { icon: '🌸', label: 'फूल आने की अवस्था', value: 'फूल आने की अवस्था' },
      { icon: '🍅', label: 'फल / फली अवस्था', value: 'फल / फली अवस्था' },
      { icon: '🌾', label: 'कटाई के करीब', value: 'कटाई के करीब' },
    ],
    mr: [
      { icon: '🌱', label: 'रोप / वाढीची अवस्था', value: 'रोप / वाढीची अवस्था' },
      { icon: '🌸', label: 'फुलोरा अवस्था', value: 'फुलोरा अवस्था' },
      { icon: '🍅', label: 'फळ / शेंगा अवस्था', value: 'फळ / शेंगा अवस्था' },
      { icon: '🌾', label: 'काढणीची अवस्था', value: 'काढणीची अवस्था' },
    ],
  },
  environmental_conditions: {
    en: [
      { icon: '🌧️', label: 'Heavy rain recently', value: 'Heavy rain recently' },
      { icon: '☀️', label: 'Dry / hot weather', value: 'Dry / hot weather' },
      { icon: '💧', label: 'Irrigating every 3–4 days', value: 'Irrigating every 3–4 days' },
      { icon: '☁️', label: 'High humidity / cloudy', value: 'High humidity / cloudy' },
    ],
    hi: [
      { icon: '🌧️', label: 'हाल में तेज बारिश', value: 'हाल में तेज बारिश' },
      { icon: '☀️', label: 'सूखा / गर्म मौसम', value: 'सूखा / गर्म मौसम' },
      { icon: '💧', label: 'हर 3–4 दिन सिंचाई', value: 'हर 3–4 दिन में सिंचाई' },
      { icon: '☁️', label: 'अधिक नमी / बादल', value: 'अधिक नमी / बादल' },
    ],
    mr: [
      { icon: '🌧️', label: 'अलीकडे जोरदार पाऊस', value: 'अलीकडे जोरदार पाऊस' },
      { icon: '☀️', label: 'कोरडे / उष्ण हवामान', value: 'कोरडे / उष्ण हवामान' },
      { icon: '💧', label: 'दर ३–४ दिवसांनी पाणी', value: 'दर ३–४ दिवसांनी पाणी' },
      { icon: '☁️', label: 'जास्त आर्द्रता / ढगाळ', value: 'जास्त आर्द्रता / ढगाळ' },
    ],
  },
  treatment_history: {
    en: [
      { icon: '🚫', label: 'No treatment yet', value: 'No treatment yet' },
      { icon: '🧪', label: 'Applied fertilizer', value: 'Applied fertilizer recently' },
      { icon: '💨', label: 'Sprayed, no improvement', value: 'Sprayed but no improvement' },
      { icon: '⚠️', label: 'Worsened after spray', value: 'Condition worsened after spray' },
    ],
    hi: [
      { icon: '🚫', label: 'अभी कोई उपचार नहीं', value: 'अभी कोई उपचार नहीं' },
      { icon: '🧪', label: 'हाल में खाद डाली', value: 'हाल में खाद डाली' },
      { icon: '💨', label: 'छिड़काव से सुधार नहीं', value: 'छिड़काव किया पर सुधार नहीं' },
      { icon: '⚠️', label: 'छिड़काव के बाद बिगड़ा', value: 'छिड़काव के बाद स्थिति बिगड़ी' },
    ],
    mr: [
      { icon: '🚫', label: 'अजून कोणताही उपाय नाही', value: 'अजून कोणताही उपाय नाही' },
      { icon: '🧪', label: 'अलीकडे खत दिले', value: 'अलीकडे खत दिले' },
      { icon: '💨', label: 'फवारणीने फरक नाही', value: 'फवारणी केली पण फरक नाही' },
      { icon: '⚠️', label: 'फवारणीनंतर त्रास वाढला', value: 'फवारणीनंतर त्रास वाढला' },
    ],
  },
}

const OFFLINE_TOPICS = {
  en: [
    { topic: 'symptoms_summary', q: 'What changes have you noticed on your crop leaves?', quick: ['Yellow leaves', 'Brown spots', 'Drying leaves'] },
    { topic: 'symptom_location', q: 'Are these symptoms appearing near the edges or throughout the leaf?', quick: ['Mostly around the edges', 'Throughout the leaf'] },
    { topic: 'affected_plants_count', q: 'Approximately how many plants are affected?', quick: ['2–5 plants', '6–20 plants', 'More than 20 plants'] },
    { topic: 'symptom_timeline', q: 'When did you first notice these symptoms, and are they getting worse?', quick: ['2–3 days ago', 'About 1 week ago', 'Getting worse daily'] },
    { topic: 'environmental_conditions', q: 'Has there been recent rainfall or how often do you irrigate?', quick: ['Heavy rain recently', 'Dry weather', 'Irrigating every 3–4 days'] },
    { topic: 'treatment_history', q: 'Have you applied any fertilizer, spray, or treatment recently?', quick: ['No treatment yet', 'Applied fertilizer recently', 'Sprayed but no improvement'] },
  ],
  hi: [
    { topic: 'symptoms_summary', q: 'आपने अपनी फसल के पत्तों पर क्या बदलाव देखे हैं?', quick: ['पीले पत्ते', 'भूरे धब्बे', 'सूखते पत्ते'] },
    { topic: 'symptom_location', q: 'क्या ये लक्षण पत्तों के किनारों पर हैं या पूरे पत्ते पर हैं?', quick: ['मुख्यतः किनारों के पास', 'पूरे पत्ते पर'] },
    { topic: 'affected_plants_count', q: 'लगभग कितने पौधे प्रभावित हैं?', quick: ['2–5 पौधे', '6–20 पौधे', '20 से अधिक पौधे'] },
    { topic: 'symptom_timeline', q: 'आपने ये लक्षण कब देखे और क्या ये बढ़ रहे हैं?', quick: ['2–3 दिन पहले', 'लगभग 1 सप्ताह पहले', 'रोज़ बढ़ रहे हैं'] },
    { topic: 'environmental_conditions', q: 'क्या हाल में बारिश हुई है या आप सिंचाई कितनी बार करते हैं?', quick: ['हाल में तेज बारिश', 'सूखा मौसम', 'हर 3–4 दिन में सिंचाई'] },
    { topic: 'treatment_history', q: 'क्या आपने हाल में कोई खाद, छिड़काव या उपचार किया है?', quick: ['अभी कोई उपचार नहीं', 'हाल में खाद डाली', 'छिड़काव के बाद भी सुधार नहीं'] },
  ],
  mr: [
    { topic: 'symptoms_summary', q: 'तुमच्या पिकाच्या पानांवर कोणते बदल दिसत आहेत?', quick: ['पाने पिवळी पडत आहेत', 'तपकिरी डाग', 'पाने वाळत आहेत'] },
    { topic: 'symptom_location', q: 'ही लक्षणे पानांच्या कडांवर आहेत की संपूर्ण पानावर आहेत?', quick: ['मुख्यतः कडांवर', 'संपूर्ण पानावर'] },
    { topic: 'affected_plants_count', q: 'अंदाजे किती झाडांवर ही लक्षणे दिसत आहेत?', quick: ['२–५ झाडे', '६–२० झाडे', '२० पेक्षा जास्त झाडे'] },
    { topic: 'symptom_timeline', q: 'ही लक्षणे कधी दिसली आणि ती वाढत आहेत का?', quick: ['२–३ दिवसांपूर्वी', 'सुमारे १ आठवड्यापूर्वी', 'दररोज वाढत आहेत'] },
    { topic: 'environmental_conditions', q: 'अलीकडे पाऊस झाला आहे का, आणि तुम्ही पाणी किती दिवसांनी देता?', quick: ['अलीकडे जोरदार पाऊस', 'कोरडे हवामान', 'दर ३–४ दिवसांनी पाणी'] },
    { topic: 'treatment_history', q: 'तुम्ही अलीकडे कोणतेही खत, फवारणी किंवा उपाय केले आहेत का?', quick: ['अजून कोणताही उपाय नाही', 'अलीकडे खत दिले', 'फवारणीनंतरही फरक नाही'] },
  ],
}

const SAATHI_COPY = {
  mr: {
    brand: 'CropGuard साथी',
    subtitle: 'आवाजावर आधारित पीक तपासणी सहाय्यक',
    chooseLangTitle: 'तुमची भाषा निवडा',
    chooseLangSub: 'CropGuard साथी तुमच्याशी निवडलेल्या भाषेत बोलेल आणि मदत करेल.',
    greeting: 'AI ला या पानाची खात्रीशीर ओळख पटलेली नाही. कृपया काही सोप्या प्रश्नांची उत्तरे द्या व फोटो जोडा म्हणजे कृषी तज्ज्ञ तपासणी करू शकतील.',
    playAudio: 'ऐका',
    pauseAudio: 'थांबा',
    resumeAudio: 'पुढे ऐका',
    replayAudio: 'पुन्हा ऐका',
    tapToSpeak: 'बोलण्यासाठी माइक दाबा',
    listeningNow: 'ऐकत आहे… आता बोला',
    tapToStop: 'थांबवण्यासाठी दाबा',
    confirmHeard: 'हे बरोबर आहे का?',
    confirmBtn: 'हो, बरोबर आहे',
    speakAgainBtn: 'पुन्हा बोला',
    editBtn: 'बदल करा',
    orTypePlaceholder: 'किंवा येथे थोडक्यात लिहा...',
    sendTextBtn: 'पाठवा',
    skipBtn: 'माहित नाही / पुढे जा',
    stepLabel: 'पायरी',
    addPhotosTitle: 'अतिरिक्त फोटो जोडा (मदतशीर)',
    uploadPhotoBtn: 'गॅलरीतून निवडा',
    cameraPhotoBtn: 'कॅमेऱ्याने फोटो घ्या',
    locationTitle: 'शेताचे ठिकाण (पर्यायी)',
    districtPh: 'जिल्हा',
    talukaPh: 'तालुका',
    villagePh: 'गाव',
    gpsBtn: 'GPS लोकेशन जोडा',
    gpsDone: 'GPS जोडले',
    finishBtn: 'तपासणी पूर्ण करून तज्ज्ञांकडे पाठवा',
    completionTitle: 'माहिती संकलित झाली!',
    completionBody: 'धन्यवाद. तुमच्या पिकाची माहिती आणि फोटो कृषी तज्ज्ञांकडे तपासणीसाठी पाठवले आहेत. तज्ज्ञ तपासणीनंतर अंतिम निदान देतील.',
    listenSummary: 'सारांश ऐका',
    caseIdLabel: 'तपासणी क्रमांक:',
    guidance: 'सुरक्षित सल्ला: तज्ज्ञांची खात्री होईपर्यंत कोणतीही रासायनिक फवारणी करू नका.',
    offlineNote: 'ऑफलाइन जतन केले आहे — नेटवर्क मिळताच तज्ज्ञांकडे आपोआप पाठवले जाईल.',
    states: { idle: 'तयार', speaking: 'बोलत आहे', paused: 'थांबले', listening: 'ऐकत आहे', processing: 'तपासत आहे', error: 'आवाज त्रुटी' },
    micErrors: {
      'not-allowed': 'माइकची परवानगी नाकारली गेली. कृपया परवानगी द्या किंवा खालील पर्याय निवडा.',
      'no-speech': 'आवाज ऐकू आला नाही. कृपया पुन्हा बोला किंवा खालील पर्याय निवडा.',
      unsupported: 'या ब्राउझरमध्ये व्हॉइस टायपिंग उपलब्ध नाही. कृपया खालील पर्याय निवडा किंवा लिहा.',
      'network-blocked': 'डेस्कटॉप ब्राउझरवर व्हॉइस सर्व्हर ब्लॉक आहे (Android वर चालतो). कृपया खालील पर्याय निवडा किंवा लिहा.',
      network: 'आवाज ओळखण्यासाठी इंटरनेट आवश्यक आहे. कृपया खालील पर्याय निवडा.',
      default: 'आवाज ओळखता आला नाही. कृपया पुन्हा प्रयत्न करा.',
    },
  },
  hi: {
    brand: 'CropGuard साथी',
    subtitle: 'आवाज़-आधारित फसल जांच सहायक',
    chooseLangTitle: 'अपनी भाषा चुनें',
    chooseLangSub: 'CropGuard साथी आपसे चुनी हुई भाषा में बात करेगा और मदद करेगा।',
    greeting: 'AI इस पत्ते की पक्की पहचान नहीं कर पाया। कृपया कुछ आसान सवालों के जवाब और फोटो दें ताकि कृषि विशेषज्ञ जांच कर सकें।',
    playAudio: 'सुनें',
    pauseAudio: 'रोकें',
    resumeAudio: 'जारी रखें',
    replayAudio: 'दोबारा सुनें',
    tapToSpeak: 'बोलने के लिए माइक दबाएं',
    listeningNow: 'सुन रहा हूँ… अब बोलें',
    tapToStop: 'रोकने के लिए दबाएं',
    confirmHeard: 'क्या यह सही है?',
    confirmBtn: 'हाँ, सही है',
    speakAgainBtn: 'दोबारा बोलें',
    editBtn: 'बदलें',
    orTypePlaceholder: 'या यहाँ संक्षेप में लिखें...',
    sendTextBtn: 'भेजें',
    skipBtn: 'पता नहीं / आगे बढ़ें',
    stepLabel: 'चरण',
    addPhotosTitle: 'अतिरिक्त फोटो जोड़ें (उपयोगी)',
    uploadPhotoBtn: 'गैलरी से चुनें',
    cameraPhotoBtn: 'कैमरे से फोटो लें',
    locationTitle: 'खेत का स्थान (वैकल्पिक)',
    districtPh: 'जिला',
    talukaPh: 'तहसील / तालुका',
    villagePh: 'गाँव',
    gpsBtn: 'GPS लोकेशन जोड़ें',
    gpsDone: 'GPS जोड़ा गया',
    finishBtn: 'जांच पूरी कर विशेषज्ञ को भेजें',
    completionTitle: 'जानकारी एकत्र हो गई!',
    completionBody: 'धन्यवाद। आपकी फसल की जानकारी और फोटो कृषि विशेषज्ञ को जांच के लिए भेजे गए हैं। विशेषज्ञ जांच के बाद अंतिम पुष्टि करेंगे।',
    listenSummary: 'सारांश सुनें',
    caseIdLabel: 'जांच केस आईडी:',
    guidance: 'सुरक्षित सलाह: विशेषज्ञ की पुष्टि से पहले कोई रासायनिक छिड़काव न करें।',
    offlineNote: 'ऑफ़लाइन सहेजा गया — इंटरनेट आने पर अपने आप विशेषज्ञ को भेजा जाएगा।',
    states: { idle: 'तैयार', speaking: 'बोल रहा है', paused: 'रुका हुआ', listening: 'सुन रहा है', processing: 'प्रोसेसिंग', error: 'ऑडियो त्रुटि' },
    micErrors: {
      'not-allowed': 'माइक की अनुमति नहीं मिली। कृपया अनुमति दें या नीचे दिए विकल्प चुनें।',
      'no-speech': 'आवाज़ सुनाई नहीं दी। कृपया फिर से बोलें या नीचे विकल्प चुनें।',
      unsupported: 'इस ब्राउज़र में वॉइस पहचान उपलब्ध नहीं है। कृपया नीचे विकल्प चुनें या लिखें।',
      'network-blocked': 'डेस्कटॉप ब्राउज़र पर वॉइस सेवा ब्लॉक है (Android पर काम करती है)। कृपया नीचे विकल्प चुनें या लिखें।',
      network: 'आवाज़ पहचान के लिए इंटरनेट आवश्यक है। कृपया नीचे विकल्प चुनें।',
      default: 'आवाज़ समझ नहीं आई। कृपया फिर से प्रयास करें।',
    },
  },
  en: {
    brand: 'CropGuard Saathi',
    subtitle: 'Voice-first crop investigation assistant',
    chooseLangTitle: 'Choose your language',
    chooseLangSub: 'CropGuard Saathi will speak and guide you in your chosen language.',
    greeting: "I noticed the AI could not confidently identify this crop condition. Let's answer a few simple questions and add photos for an agricultural expert.",
    playAudio: 'Play',
    pauseAudio: 'Pause',
    resumeAudio: 'Resume',
    replayAudio: 'Repeat',
    tapToSpeak: 'Tap microphone to speak',
    listeningNow: 'Listening… speak now',
    tapToStop: 'Tap to stop',
    confirmHeard: 'Did you say:',
    confirmBtn: 'Confirm',
    speakAgainBtn: 'Speak again',
    editBtn: 'Edit',
    orTypePlaceholder: 'Or type your answer here...',
    sendTextBtn: 'Send',
    skipBtn: "Don't know / Skip",
    stepLabel: 'Step',
    addPhotosTitle: 'Add additional photos (helpful)',
    uploadPhotoBtn: 'Choose from gallery',
    cameraPhotoBtn: 'Take photo (Camera)',
    locationTitle: 'Farm location (optional)',
    districtPh: 'District',
    talukaPh: 'Taluka',
    villagePh: 'Village',
    gpsBtn: 'Attach GPS',
    gpsDone: 'GPS attached',
    finishBtn: 'Submit investigation to expert',
    completionTitle: 'Investigation ready for expert review',
    completionBody: 'Thank you. I have collected your crop observations and photographs for an agricultural expert to examine. This is not yet a confirmed diagnosis.',
    listenSummary: 'Listen to summary',
    caseIdLabel: 'Investigation ID:',
    guidance: 'Safe preliminary care: keep affected leaves away from healthy plants and avoid chemical sprays until an expert confirms.',
    offlineNote: 'Saved offline — will sync automatically to the expert queue when connected.',
    states: { idle: 'Ready', speaking: 'Speaking', paused: 'Paused', listening: 'Listening', processing: 'Processing', error: 'Mic notice' },
    micErrors: {
      'not-allowed': 'Microphone permission was denied. Allow mic access or tap an option below.',
      'no-speech': 'No speech detected. Please speak again or tap an option below.',
      unsupported: 'Voice recognition is not supported in this browser. Please tap an option or type below.',
      'network-blocked': 'Browser speech service is blocked on this desktop browser (works on Android Chrome). Tap an option or type below.',
      network: 'Voice recognition needs internet connectivity. Please tap an option below.',
      default: 'Could not recognize speech. Please try again or tap an option below.',
    },
  },
}

function readRememberedLang(fallback) {
  try {
    const saved = window.localStorage.getItem(SAATHI_LANG_KEY)
    if (saved === 'mr' || saved === 'hi' || saved === 'en') return saved
  } catch {
    // Ignore storage errors
  }
  return fallback === 'en' ? 'en' : fallback === 'hi' ? 'hi' : 'mr'
}

export default function AssistantPanel({
  diagnosis,
  initialLanguage = 'mr',
  isOnline,
  photo = null,
  reportId = null,
}) {
  const [hasChosenLanguage, setHasChosenLanguage] = useState(false)
  const [assistantLang, setAssistantLang] = useState(() => readRememberedLang(initialLanguage))
  const copy = SAATHI_COPY[assistantLang] ?? SAATHI_COPY.mr

  const idempotencyKeyRef = useRef(createIdempotencyKey())
  const stopListenRef = useRef(null)
  const photoBlobsRef = useRef({})
  const originalUploadedRef = useRef(false)

  const [voiceState, setVoiceState] = useState('idle')
  const [voiceError, setVoiceError] = useState('')
  const [recognizedDraft, setRecognizedDraft] = useState('')
  const [isEditingSpeech, setIsEditingSpeech] = useState(false)

  const [caseId, setCaseId] = useState(null)
  const [investigationStatus, setInvestigationStatus] = useState('Information Collection In Progress')
  const [investigationComplete, setInvestigationComplete] = useState(false)
  const [collectedSlots, setCollectedSlots] = useState(() => {
    const cropName = diagnosis?.cropEn || diagnosis?.crop
    return cropName && !['unknown', 'other', 'uncertain crop'].includes(String(cropName).toLowerCase())
      ? { crop_name: cropName }
      : {}
  })
  const [askedTopics, setAskedTopics] = useState(['symptoms_summary'])
  const [skippedTopics, setSkippedTopics] = useState([])
  const [currentTopic, setCurrentTopic] = useState('symptoms_summary')
  const [currentQuestion, setCurrentQuestion] = useState(
    () => (OFFLINE_TOPICS[assistantLang] ?? OFFLINE_TOPICS.mr)[0].q,
  )
  const [messages, setMessages] = useState([])
  const [note, setNote] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [stepNumber, setStepNumber] = useState(1)

  // Multi-image state
  const [selectedPurpose, setSelectedPurpose] = useState('close_up_leaf')
  const [attachedPhotos, setAttachedPhotos] = useState([])
  const [originalImageId, setOriginalImageId] = useState(null)

  // Auto-captured GPS coordinates (never invented if unavailable/denied)
  const [coordinates, setCoordinates] = useState(() =>
    photo?.coordinates
      ? { lat: photo.coordinates.lat, lng: photo.coordinates.lng, consented: true }
      : null,
  )

  useEffect(() => {
    if (coordinates || typeof navigator === 'undefined' || !navigator.geolocation) return
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setCoordinates({
          lat: Number(pos.coords.latitude.toFixed(6)),
          lng: Number(pos.coords.longitude.toFixed(6)),
          consented: true,
        })
      },
      () => {},
      { enableHighAccuracy: false, timeout: 6000 },
    )
  }, [coordinates])

  const aiAnalysisPayload = useMemo(
    () => ({
      mobile_class_id: diagnosis?.classId || 'unknown',
      mobile_crop: diagnosis?.cropEn || diagnosis?.crop || 'unknown',
      mobile_disease: diagnosis?.diseaseEn || diagnosis?.disease || 'unknown',
      mobile_confidence: typeof diagnosis?.confidence === 'number' ? diagnosis.confidence : null,
      is_uncertain: Boolean(diagnosis?.isUncertain ?? true),
      disagreement_flagged: Boolean(diagnosis?.disagreementFlagged),
      model_version: diagnosis?.modelVersion || 'mobilenet_v3_small',
    }),
    [diagnosis],
  )

  useEffect(() => {
    let cancelled = false
    if (!photo?.blob) return undefined
    ;(async () => {
      try {
        const imgId = await storeInvestigationBlob(photo.blob, photo.blob.type || 'image/jpeg')
        if (!cancelled) setOriginalImageId(imgId)
      } catch {
        // Ignore storage errors
      }
    })()
    return () => {
      cancelled = true
    }
  }, [photo])

  useEffect(() => () => {
    stopSpeaking()
    stopListenRef.current?.()
  }, [])

  function speakPrompt(text, lang = assistantLang) {
    if (!isTtsSupported()) return
    speakText(text, lang, {
      apiBase: API_BASE,
      isOnline,
      onStart: () => setVoiceState('speaking'),
      onEnd: () => setVoiceState((prev) => (prev === 'speaking' ? 'idle' : prev)),
      onError: () => setVoiceState('idle'),
    })
  }

  function handleSelectLanguage(lang) {
    unlockAudio()
    setAssistantLang(lang)
    setHasChosenLanguage(true)
    try {
      window.localStorage.setItem(SAATHI_LANG_KEY, lang)
    } catch {
      // Ignore
    }
    const langCopy = SAATHI_COPY[lang] ?? SAATHI_COPY.mr
    const topicList = OFFLINE_TOPICS[lang] ?? OFFLINE_TOPICS.mr
    const activeQ = (topicList.find((t) => t.topic === currentTopic) ?? topicList[0]).q
    setCurrentQuestion(activeQ)
    if (messages.length === 0) {
      setMessages([
        {
          role: 'assistant',
          text: `${langCopy.greeting} ${activeQ}`,
          timestamp: new Date().toISOString(),
          topic: currentTopic,
        },
      ])
    }
    speakPrompt(`${langCopy.greeting} ${activeQ}`, lang)
  }

  function handleMicToggle() {
    setVoiceError('')
    if (voiceState === 'listening') {
      stopListenRef.current?.()
      stopListenRef.current = null
      setVoiceState('idle')
      return
    }
    stopSpeaking()
    setRecognizedDraft('')
    setIsEditingSpeech(false)

    if (!isSttSupported()) {
      setVoiceState('error')
      setVoiceError(copy.micErrors.unsupported)
      return
    }

    stopListenRef.current = startListening(assistantLang, {
      apiBase: isOnline ? API_BASE : undefined,
      getToken: isOnline ? () => getFarmerJwt(API_BASE) : undefined,
      onStart: () => setVoiceState('listening'),
      onResult: (transcript) => {
        setVoiceState('idle')
        setRecognizedDraft(transcript)
      },
      onError: (code) => {
        setVoiceState('error')
        setVoiceError(copy.micErrors[code] || copy.micErrors.default)
      },
      onEnd: () => {
        setVoiceState((prev) => (prev === 'listening' ? 'idle' : prev))
      },
    })
  }

  async function persistOfflineState(overrides = {}) {
    try {
      const now = new Date().toISOString()
      await saveInvestigationOffline({
        idempotencyKey: idempotencyKeyRef.current,
        caseId: overrides.caseId ?? caseId ?? undefined,
        reportId: reportId ?? undefined,
        language: assistantLang,
        cropId: String(collectedSlots.crop_name || diagnosis?.cropEn || diagnosis?.crop || 'unknown'),
        anomalyReason: diagnosis?.disagreementFlagged
          ? 'model_disagreement'
          : 'uncertain_or_unknown_disease',
        aiAnalysis: aiAnalysisPayload,
        location: {
          coordinates: coordinates || undefined,
        },
        collectedSlots: overrides.collectedSlots ?? collectedSlots,
        askedTopics: overrides.askedTopics ?? askedTopics,
        skippedTopics: overrides.skippedTopics ?? skippedTopics,
        conversationHistory: overrides.messages ?? messages,
        originalImageId: originalImageId ?? undefined,
        originalImageUploaded: overrides.originalImageUploaded ?? false,
        additionalImages: overrides.attachedPhotos ?? attachedPhotos,
        investigationComplete: overrides.investigationComplete ?? investigationComplete,
        syncStatus: overrides.syncStatus ?? 'pending',
        createdAt: now,
        updatedAt: now,
      })
    } catch {
      // Ignore if IndexedDB unavailable
    }
  }

  function runOfflineAdaptiveTurn({ userMessage, skip, finalize }) {
    const now = new Date().toISOString()
    const nextSlots = { ...collectedSlots }
    const nextSkipped = [...skippedTopics]
    const nextAsked = [...askedTopics]
    const nextHistory = [...messages]

    if (skip && currentTopic) {
      if (!nextSkipped.includes(currentTopic)) nextSkipped.push(currentTopic)
      nextHistory.push({ role: 'farmer', text: "(Skipped / Don't know)", timestamp: now, topic: currentTopic, skipped: true })
    } else if (userMessage.trim()) {
      if (currentTopic) {
        nextSlots[currentTopic] = userMessage.trim()
        if (currentTopic === 'symptoms_summary') {
          nextSlots.symptoms_list = [...(nextSlots.symptoms_list || []), userMessage.trim()]
        }
      }
      nextHistory.push({ role: 'farmer', text: userMessage.trim(), timestamp: now, topic: currentTopic || undefined })
    }

    const topicList = OFFLINE_TOPICS[assistantLang] ?? OFFLINE_TOPICS.mr
    const done = new Set([...nextAsked, ...nextSkipped])
    const nextEntry = finalize ? null : topicList.find((t) => !done.has(t.topic) && !nextSlots[t.topic])
    const isDone = Boolean(finalize) || !nextEntry
    const nextTopicId = nextEntry ? nextEntry.topic : null
    if (nextTopicId && !nextAsked.includes(nextTopicId)) nextAsked.push(nextTopicId)

    const nextQ = isDone ? copy.completionBody : nextEntry.q
    nextHistory.push({ role: 'assistant', text: nextQ, timestamp: now, topic: nextTopicId || undefined })

    setCollectedSlots(nextSlots)
    setSkippedTopics(nextSkipped)
    setAskedTopics(nextAsked)
    setCurrentTopic(nextTopicId)
    setCurrentQuestion(nextQ)
    setMessages(nextHistory)
    setStepNumber((prev) => prev + 1)

    if (isDone) {
      setInvestigationComplete(true)
      setInvestigationStatus('Awaiting Officer Review')
    }
    speakPrompt(nextQ)
    void persistOfflineState({
      collectedSlots: nextSlots,
      skippedTopics: nextSkipped,
      askedTopics: nextAsked,
      messages: nextHistory,
      investigationComplete: isDone,
      syncStatus: 'pending',
    })
  }

  async function submitAnswer({ userMessage = '', skip = false, finalize = false }) {
    if (submitting) return
    if (!skip && !finalize && !userMessage.trim()) return

    setSubmitting(true)
    setVoiceState('processing')
    setRecognizedDraft('')
    setIsEditingSpeech(false)
    setNote('')
    setVoiceError('')

    if (!isOnline) {
      runOfflineAdaptiveTurn({ userMessage, skip, finalize })
      setSubmitting(false)
      setVoiceState('idle')
      return
    }

    const now = new Date().toISOString()
    const optimisticMessages = [...messages]
    if (skip && currentTopic) {
      optimisticMessages.push({ role: 'farmer', text: "(Skipped / Don't know)", timestamp: now, topic: currentTopic, skipped: true })
    } else if (userMessage.trim()) {
      optimisticMessages.push({ role: 'farmer', text: userMessage.trim(), timestamp: now, topic: currentTopic || undefined })
    }

    try {
      const token = await getFarmerJwt(API_BASE)
      const res = await fetch(`${API_BASE}/assistant/turn`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          language: assistantLang,
          crop_id: String(collectedSlots.crop_name || diagnosis?.cropEn || diagnosis?.crop || 'unknown'),
          mobile_class_id: diagnosis?.classId || 'unknown',
          is_uncertain: Boolean(diagnosis?.isUncertain ?? true),
          disagreement_flagged: Boolean(diagnosis?.disagreementFlagged),
          user_message: userMessage,
          coordinates: coordinates || null,
          report_id: reportId || null,
          case_id: caseId || null,
          idempotency_key: idempotencyKeyRef.current,
          current_topic: currentTopic || null,
          skip_current_question: skip,
          finalize_investigation: finalize,
          collected_slots: collectedSlots,
          asked_topics: askedTopics,
          skipped_topics: skippedTopics,
          uploaded_image_purposes: attachedPhotos.map((p) => p.purpose),
          conversation_history: messages,
          ai_analysis: aiAnalysisPayload,
        }),
      })
      if (!res.ok) throw new Error(`Assistant request failed (${res.status})`)
      const data = await res.json()

      const nextCaseId = data.case_id || data.created_case_id || caseId
      const nextHistory = [
        ...optimisticMessages,
        {
          role: 'assistant',
          text: data.reply,
          timestamp: new Date().toISOString(),
          topic: data.next_topic || undefined,
        },
      ]

      setCaseId(nextCaseId)
      setCollectedSlots(data.collected_slots || collectedSlots)
      setAskedTopics(data.asked_topics || askedTopics)
      setSkippedTopics(data.skipped_topics || skippedTopics)
      setCurrentTopic(data.next_topic ?? null)
      setCurrentQuestion(data.reply)
      setInvestigationStatus(data.investigation_status || 'Information Collection In Progress')
      setInvestigationComplete(Boolean(data.investigation_complete))
      setMessages(nextHistory)
      setStepNumber((prev) => prev + 1)

      if (nextCaseId && photo?.blob && !originalUploadedRef.current) {
        try {
          const fd = new FormData()
          fd.append('image', photo.blob, 'original-scan.jpg')
          fd.append('purpose', 'original_scan')
          const upRes = await fetch(`${API_BASE}/field-cases/${nextCaseId}/images`, {
            method: 'POST',
            headers: { Authorization: `Bearer ${token}` },
            body: fd,
          })
          if (upRes.ok) originalUploadedRef.current = true
        } catch {
          // Non-fatal
        }
      }

      // Upload any additional photos that were attached before caseId existed
      let updatedAttached = attachedPhotos
      if (nextCaseId && attachedPhotos.some((p) => !p.uploaded)) {
        const nextAttachedList = []
        for (const img of attachedPhotos) {
          const blob = photoBlobsRef.current[img.localId]
          if (img.uploaded || !blob) {
            nextAttachedList.push(img)
            continue
          }
          try {
            const fd = new FormData()
            fd.append('image', blob, `${img.localId}.jpg`)
            fd.append('purpose', img.purpose || 'other')
            const imgRes = await fetch(`${API_BASE}/field-cases/${nextCaseId}/images`, {
              method: 'POST',
              headers: { Authorization: `Bearer ${token}` },
              body: fd,
            })
            nextAttachedList.push(imgRes.ok ? { ...img, uploaded: true } : img)
          } catch {
            nextAttachedList.push(img)
          }
        }
        updatedAttached = nextAttachedList
        setAttachedPhotos(nextAttachedList)
      }

      speakPrompt(data.reply)
      await persistOfflineState({
        caseId: nextCaseId,
        originalImageUploaded: originalUploadedRef.current,
        attachedPhotos: updatedAttached,
        collectedSlots: data.collected_slots || collectedSlots,
        askedTopics: data.asked_topics || askedTopics,
        skippedTopics: data.skipped_topics || skippedTopics,
        messages: nextHistory,
        investigationComplete: Boolean(data.investigation_complete),
        syncStatus: 'synced',
      })
    } catch {
      runOfflineAdaptiveTurn({ userMessage, skip, finalize })
    } finally {
      setSubmitting(false)
      setVoiceState((prev) => (prev === 'processing' ? 'idle' : prev))
    }
  }

  async function handleAttachPhoto(event) {
    const files = Array.from(event.target.files || [])
    event.target.value = ''
    if (files.length === 0) return

    for (const file of files) {
      const previewUrl =
        typeof URL !== 'undefined' && typeof URL.createObjectURL === 'function'
          ? URL.createObjectURL(file)
          : ''
      const localId = `photo-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`
      photoBlobsRef.current[localId] = file
      let imageId = localId
      try {
        imageId = await storeInvestigationBlob(file, file.type || 'image/jpeg')
      } catch {
        // Fallback
      }

      let uploaded = false
      if (isOnline && caseId) {
        try {
          const token = await getFarmerJwt(API_BASE)
          const fd = new FormData()
          fd.append('image', file, file.name || `${selectedPurpose}.jpg`)
          fd.append('purpose', selectedPurpose)
          const res = await fetch(`${API_BASE}/field-cases/${caseId}/images`, {
            method: 'POST',
            headers: { Authorization: `Bearer ${token}` },
            body: fd,
          })
          if (res.ok) uploaded = true
        } catch {
          uploaded = false
        }
      }

      const nextList = [
        ...attachedPhotos,
        {
          localId,
          imageId,
          purpose: selectedPurpose,
          previewUrl,
          uploaded,
          createdAt: new Date().toISOString(),
        },
      ]
      setAttachedPhotos(nextList)
      void persistOfflineState({ attachedPhotos: nextList, syncStatus: 'pending' })
    }
  }

  function handleRemovePhoto(localId) {
    const nextList = attachedPhotos.filter((p) => p.localId !== localId)
    setAttachedPhotos(nextList)
    void persistOfflineState({ attachedPhotos: nextList })
  }

  const visualOptions =
    (currentTopic && VISUAL_CHOICES[currentTopic]?.[assistantLang]) ||
    (OFFLINE_TOPICS[assistantLang]?.find((t) => t.topic === currentTopic)?.quick || []).map((q) => ({
      icon: '👉',
      label: q,
      value: q,
    }))

  // 1. LANGUAGE SELECTION SCREEN
  if (!hasChosenLanguage) {
    return (
      <section aria-labelledby="saathi-title" className="saathi-shell">
        <div className="saathi-header">
          <div className="saathi-brand">
            <div className="saathi-avatar">
              <Sparkles aria-hidden="true" size={22} />
            </div>
            <div>
              <h2 className="saathi-title" id="saathi-title">{copy.brand}</h2>
              <p className="saathi-subtitle">{copy.subtitle}</p>
            </div>
          </div>
        </div>

        <div style={{ marginTop: 14 }}>
          <h3 style={{ margin: 0, fontSize: 16, color: '#064e3b' }}>{copy.chooseLangTitle}</h3>
          <p style={{ margin: '4px 0 0', fontSize: 13, color: '#475569' }}>{copy.chooseLangSub}</p>
        </div>

        <div className="saathi-lang-grid">
          <button className="saathi-lang-card" onClick={() => handleSelectLanguage('mr')} type="button">
            <strong>मराठी</strong>
            <span>Marathi (ऐका व बोला)</span>
          </button>
          <button className="saathi-lang-card" onClick={() => handleSelectLanguage('hi')} type="button">
            <strong>हिन्दी</strong>
            <span>Hindi (सुनें और बोलें)</span>
          </button>
          <button className="saathi-lang-card" onClick={() => handleSelectLanguage('en')} type="button">
            <strong>English</strong>
            <span>Listen &amp; Speak</span>
          </button>
        </div>
      </section>
    )
  }

  const progressPct = investigationComplete ? 100 : Math.min(95, Math.round((stepNumber / 6) * 100))

  return (
    <section aria-labelledby="saathi-title" className="saathi-shell">
      {/* Header */}
      <div className="saathi-header">
        <div className="saathi-brand">
          <div className="saathi-avatar">
            <Volume2 aria-hidden="true" size={22} />
          </div>
          <div>
            <h2 className="saathi-title" id="saathi-title">{copy.brand}</h2>
            <p className="saathi-subtitle">{copy.subtitle}</p>
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
          <span
            className={`saathi-state-pill ${
              voiceState === 'listening'
                ? 'saathi-state-pill--listening'
                : voiceState === 'speaking'
                  ? 'saathi-state-pill--speaking'
                  : voiceState === 'processing'
                    ? 'saathi-state-pill--processing'
                    : ''
            }`}
          >
            {copy.states[voiceState] || copy.states.idle}
          </span>
          {['mr', 'hi', 'en'].map((code) => (
            <button
              className="saathi-audio-btn"
              key={code}
              onClick={() => handleSelectLanguage(code)}
              style={{
                minHeight: 32,
                padding: '4px 10px',
                borderColor: assistantLang === code ? '#15803d' : '#cbd5e1',
                background: assistantLang === code ? '#dcfce7' : '#fff',
              }}
              type="button"
            >
              {code === 'mr' ? 'मराठी' : code === 'hi' ? 'हिन्दी' : 'EN'}
            </button>
          ))}
        </div>
      </div>

      {/* Progress */}
      <div className="saathi-progress">
        <span>{copy.stepLabel} {Math.min(stepNumber, 6)} / 6</span>
        <div className="saathi-progress__bar" role="progressbar" aria-valuenow={progressPct} aria-valuemin={0} aria-valuemax={100}>
          <span style={{ width: `${progressPct}%` }} />
        </div>
      </div>

      {/* Safe Preliminary Guidance */}
      <p style={{ fontSize: 13, background: '#f0fdf4', padding: '10px 12px', borderRadius: 12, color: '#166534', marginTop: 12 }}>
        <ShieldAlert aria-hidden="true" size={14} style={{ display: 'inline', marginRight: 6 }} />
        {copy.guidance}
      </p>

      {/* COMPLETION SCREEN */}
      {investigationComplete ? (
        <div className="saathi-question-card">
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, color: '#166534' }}>
            <CheckCircle2 size={26} />
            <h3 style={{ margin: 0, fontSize: 18 }}>{copy.completionTitle}</h3>
          </div>
          <p style={{ fontSize: 14, color: '#334155', marginTop: 10, lineHeight: 1.5 }}>
            {copy.completionBody}
          </p>
          <div className="saathi-audio-bar">
            <button
              className="saathi-audio-btn saathi-audio-btn--primary"
              onClick={() => speakPrompt(copy.completionBody)}
              type="button"
            >
              <Volume2 size={16} /> {copy.listenSummary}
            </button>
          </div>
          <div
            role="status"
            style={{
              marginTop: 14,
              padding: '12px 14px',
              borderRadius: 12,
              background: '#e0f2fe',
              color: '#075985',
              fontSize: 14,
              fontWeight: 700,
            }}
          >
            <div>{copy.caseIdLabel} {caseId || 'Offline Pending Sync'}</div>
            <div style={{ fontSize: 12, fontWeight: 500, marginTop: 4 }}>{investigationStatus}</div>
          </div>
        </div>
      ) : (
        <>
          {/* FOCUSED ONE-QUESTION CARD */}
          <div className="saathi-question-card">
            <p className="saathi-question-text">{currentQuestion}</p>
            <div className="saathi-audio-bar">
              <button
                className="saathi-audio-btn saathi-audio-btn--primary"
                onClick={() => {
                  unlockAudio()
                  speakPrompt(currentQuestion)
                }}
                type="button"
              >
                <Play size={15} /> {copy.playAudio}
              </button>
              {voiceState === 'speaking' && (
                <button
                  className="saathi-audio-btn"
                  onClick={() => {
                    pauseSpeaking()
                    setVoiceState('paused')
                  }}
                  type="button"
                >
                  <Pause size={15} /> {copy.pauseAudio}
                </button>
              )}
              {voiceState === 'paused' && (
                <button
                  className="saathi-audio-btn"
                  onClick={() => {
                    resumeSpeaking()
                    setVoiceState('speaking')
                  }}
                  type="button"
                >
                  <Play size={15} /> {copy.resumeAudio}
                </button>
              )}
              <button
                className="saathi-audio-btn"
                onClick={() => speakPrompt(currentQuestion)}
                type="button"
              >
                <RotateCcw size={15} /> {copy.replayAudio}
              </button>
            </div>
          </div>

          {currentTopic !== 'request_photos' && (
            <>
              {/* VOICE-FIRST MICROPHONE STAGE */}
              <div className="saathi-voice-stage">
            <div className="saathi-mic-wrap">
              {voiceState === 'listening' && <span className="saathi-mic-pulse" aria-hidden="true" />}
              <button
                aria-label={voiceState === 'listening' ? copy.tapToStop : copy.tapToSpeak}
                className={`saathi-mic-btn ${voiceState === 'listening' ? 'saathi-mic-btn--listening' : ''}`}
                disabled={submitting}
                onClick={handleMicToggle}
                type="button"
              >
                {voiceState === 'listening' ? <MicOff size={30} /> : <Mic size={30} />}
              </button>
            </div>

            {voiceState === 'listening' ? (
              <>
                <div className="saathi-waveform" aria-hidden="true">
                  <span /><span /><span /><span /><span />
                </div>
                <strong style={{ fontSize: 13, color: '#b91c1c' }}>{copy.listeningNow}</strong>
              </>
            ) : (
              <strong style={{ fontSize: 13, color: '#166534' }}>{copy.tapToSpeak}</strong>
            )}

            {voiceError && (
              <p role="status" style={{ margin: 0, fontSize: 12, color: '#991b1b', textAlign: 'center' }}>
                {voiceError}
              </p>
            )}

            {/* Speech Confirmation Box — never silently submits */}
            {recognizedDraft && (
              <div className="saathi-confirm-box">
                <strong style={{ fontSize: 12, color: '#166534' }}>{copy.confirmHeard}</strong>
                {isEditingSpeech ? (
                  <input
                    className="cg-input"
                    onChange={(e) => setRecognizedDraft(e.target.value)}
                    type="text"
                    value={recognizedDraft}
                  />
                ) : (
                  <p style={{ margin: 0, fontSize: 15, fontWeight: 700, color: '#0f172a' }}>
                    &ldquo;{recognizedDraft}&rdquo;
                  </p>
                )}
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                  <button
                    className="saathi-audio-btn saathi-audio-btn--primary"
                    onClick={() => submitAnswer({ userMessage: recognizedDraft })}
                    type="button"
                  >
                    <Check size={15} /> {copy.confirmBtn}
                  </button>
                  <button
                    className="saathi-audio-btn"
                    onClick={handleMicToggle}
                    type="button"
                  >
                    <Mic size={15} /> {copy.speakAgainBtn}
                  </button>
                  <button
                    className="saathi-audio-btn"
                    onClick={() => setIsEditingSpeech((v) => !v)}
                    type="button"
                  >
                    <Edit3 size={15} /> {copy.editBtn}
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* LARGE VISUAL ANSWER CARDS */}
          {visualOptions.length > 0 && (
            <div className="saathi-visual-grid">
              {visualOptions.map((opt) => (
                <button
                  className="saathi-visual-card"
                  disabled={submitting}
                  key={opt.value}
                  onClick={() => submitAnswer({ userMessage: opt.value })}
                  type="button"
                >
                  <span className="saathi-visual-icon" aria-hidden="true">{opt.icon}</span>
                  <span>{opt.label}</span>
                </button>
              ))}
            </div>
          )}

          {/* OPTIONAL TEXT INPUT + SKIP */}
          <form
            onSubmit={(e) => {
              e.preventDefault()
              submitAnswer({ userMessage: note })
            }}
            style={{ marginTop: 12, display: 'flex', gap: 8, flexWrap: 'wrap' }}
          >
            <input
              aria-label={copy.orTypePlaceholder}
              className="cg-input"
              onChange={(e) => setNote(e.target.value)}
              placeholder={copy.orTypePlaceholder}
              style={{ flex: 1, minWidth: 180 }}
              type="text"
              value={note}
            />
            <button
              className="saathi-audio-btn saathi-audio-btn--primary"
              disabled={submitting || !note.trim()}
              type="submit"
            >
              <Send size={15} /> {copy.sendTextBtn}
            </button>
            <button
              className="saathi-audio-btn"
              disabled={submitting}
              onClick={() => submitAnswer({ skip: true })}
              type="button"
            >
              <SkipForward size={15} /> {copy.skipBtn}
            </button>
          </form>
            </>
          )}

          {/* MULTI-PHOTO COLLECTION */}
          <div style={{ marginTop: 14, padding: 12, borderRadius: 14, background: '#ffffff', border: '1px solid #d1e7d6' }}>
            <strong style={{ fontSize: 13, display: 'flex', alignItems: 'center', gap: 6, color: '#064e3b' }}>
              <Camera size={16} /> {copy.addPhotosTitle}
            </strong>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 8 }}>
              <select
                aria-label="Photo purpose"
                className="cg-input cg-select"
                onChange={(e) => setSelectedPurpose(e.target.value)}
                style={{ flex: 1, minWidth: 160 }}
                value={selectedPurpose}
              >
                {PHOTO_PURPOSES.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p[assistantLang] || p.en}
                  </option>
                ))}
              </select>
              <label className="saathi-audio-btn saathi-audio-btn--primary" style={{ cursor: 'pointer' }}>
                <Camera size={15} />
                <span>{copy.cameraPhotoBtn}</span>
                <input
                  accept="image/jpeg,image/png,image/webp"
                  capture="environment"
                  onChange={handleAttachPhoto}
                  style={{ display: 'none' }}
                  type="file"
                />
              </label>
              <label className="saathi-audio-btn" style={{ cursor: 'pointer' }}>
                <Camera size={15} />
                <span>{copy.uploadPhotoBtn}</span>
                <input
                  accept="image/jpeg,image/png,image/webp"
                  multiple
                  onChange={handleAttachPhoto}
                  style={{ display: 'none' }}
                  type="file"
                />
              </label>
            </div>

            {attachedPhotos.length > 0 && (
              <div className="saathi-photo-grid">
                {attachedPhotos.map((img) => {
                  const pObj = PHOTO_PURPOSES.find((p) => p.id === img.purpose)
                  return (
                    <div className="saathi-photo-thumb" key={img.localId}>
                      <button
                        aria-label="Remove photo"
                        className="saathi-photo-remove"
                        onClick={() => handleRemovePhoto(img.localId)}
                        type="button"
                      >
                        <X size={12} />
                      </button>
                      {img.previewUrl && <img alt={img.purpose} src={img.previewUrl} />}
                      <span style={{ fontSize: 11, fontWeight: 600 }}>
                        {pObj ? pObj[assistantLang] || pObj.en : img.purpose}
                      </span>
                    </div>
                  )
                })}
              </div>
            )}
          </div>

          {/* FINAL SUBMIT BUTTON */}
          <button
            className="farmer-action farmer-action--primary"
            disabled={submitting}
            onClick={() => submitAnswer({ finalize: true })}
            style={{ marginTop: 14, width: '100%' }}
            type="button"
          >
            <CheckCircle2 size={18} />
            <span>{copy.finishBtn}</span>
          </button>
        </>
      )}

      {!isOnline && (
        <p className="farmer-offline-note" role="status" style={{ marginTop: 10 }}>
          {copy.offlineNote}
        </p>
      )}
    </section>
  )
}
