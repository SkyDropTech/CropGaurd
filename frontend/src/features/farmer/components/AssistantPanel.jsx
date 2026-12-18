import { useEffect, useMemo, useRef, useState } from 'react'
import {
  Bot,
  Camera,
  CheckCircle2,
  MapPin,
  Send,
  ShieldAlert,
  SkipForward,
} from 'lucide-react'
import {
  appendInvestigationImageOffline,
  getFarmerJwt,
  saveInvestigationOffline,
  storeInvestigationBlob,
} from '../../../services/sync/investigationSync.ts'
import { createIdempotencyKey } from '../../../services/sync/syncQueue.ts'

const API_BASE =
  (typeof import.meta !== 'undefined' && import.meta.env?.VITE_API_BASE_URL) ||
  'http://127.0.0.1:8000/api/v1'

const PHOTO_PURPOSES = [
  { id: 'close_up_leaf', mr: 'पानाचा जवळून फोटो', hi: 'पत्ते की नज़दीकी फोटो', en: 'Close-up of affected leaf' },
  { id: 'entire_plant', mr: 'संपूर्ण झाडाचा फोटो', hi: 'पूरे पौधे की फोटो', en: 'Entire plant' },
  { id: 'leaf_underside', mr: 'पानाची खालची बाजू', hi: 'पत्ते का निचला हिस्सा', en: 'Underside of leaf' },
  { id: 'another_plant', mr: 'दुसऱ्या बाधित झाडाचा फोटो', hi: 'दूसरे प्रभावित पौधे की फोटो', en: 'Another affected plant' },
  { id: 'field_distribution', mr: 'शेतातील प्रसाराचा फोटो', hi: 'खेत में फैलाव की फोटो', en: 'Field distribution' },
]

const OFFLINE_TOPICS = {
  en: [
    { topic: 'symptoms_summary', q: 'What changes have you observed on the leaves or plant (yellow/brown/black patches, curling, drying, or holes)?', quick: ['Yellow patches', 'Brown/black spots', 'Leaves curling or drying'] },
    { topic: 'symptom_location', q: 'Are these symptoms appearing on the edges of the leaves, throughout the leaf, or on new/old leaves?', quick: ['Mostly around the edges', 'Throughout the leaf', 'Underside of leaves'] },
    { topic: 'affected_plants_count', q: 'Approximately how many plants are showing these symptoms?', quick: ['1–5 plants', 'Around 10–20 plants', 'More than 25 plants'] },
    { topic: 'symptom_timeline', q: 'When did you first notice these symptoms, and did they appear suddenly or gradually?', quick: ['2–3 days ago', 'About 1 week ago', 'Getting worse daily'] },
    { topic: 'environmental_conditions', q: 'Has there been recent rainfall or unusual weather, and how often are you irrigating?', quick: ['Heavy rain recently', 'Dry / hot weather', 'Irrigating every 3–4 days'] },
    { topic: 'treatment_history', q: 'Have you recently applied any fertilizer, spray, or treatment?', quick: ['No treatment yet', 'Applied fertilizer recently', 'Sprayed but no improvement'] },
  ],
  hi: [
    { topic: 'symptoms_summary', q: 'आपने पत्तों या पौधे पर क्या बदलाव देखे हैं (पीले/भूरे/काले धब्बे, मुड़ना, सूखना या छेद)?', quick: ['पीले धब्बे', 'भूरे/काले निशान', 'पत्ते मुड़ना या सूखना'] },
    { topic: 'symptom_location', q: 'क्या ये लक्षण पत्तों के किनारों पर हैं, पूरे पत्ते पर हैं, या नई/पुरानी पत्तियों पर हैं?', quick: ['मुख्यतः किनारों पर', 'पूरे पत्ते पर', 'पत्ते के निचले हिस्से में'] },
    { topic: 'affected_plants_count', q: 'लगभग कितने पौधों में ये लक्षण दिखाई दे रहे हैं?', quick: ['1–5 पौधे', 'लगभग 10–20 पौधे', '25 से अधिक पौधे'] },
    { topic: 'symptom_timeline', q: 'आपने ये लक्षण सबसे पहले कब देखे, और क्या ये अचानक दिखे या धीरे-धीरे बढ़े?', quick: ['2–3 दिन पहले', 'लगभग 1 सप्ताह पहले', 'रोज़ बढ़ रहे हैं'] },
    { topic: 'environmental_conditions', q: 'क्या हाल में बारिश या असामान्य मौसम रहा है, और सिंचाई कितनी बार कर रहे हैं?', quick: ['हाल में तेज बारिश', 'सूखा / गर्म मौसम', 'हर 3–4 दिन में सिंचाई'] },
    { topic: 'treatment_history', q: 'क्या आपने हाल में कोई खाद, छिड़काव या उपचार किया है?', quick: ['अभी कोई उपचार नहीं', 'हाल में खाद डाली', 'छिड़काव के बाद भी सुधार नहीं'] },
  ],
  mr: [
    { topic: 'symptoms_summary', q: 'पानांवर किंवा झाडावर कोणते बदल दिसत आहेत (पिवळे/तपकिरी/काळे डाग, वळणे, वाळणे किंवा छिद्रे)?', quick: ['पिवळे डाग', 'तपकिरी/काळे ठिपके', 'पाने वळणे किंवा वाळणे'] },
    { topic: 'symptom_location', q: 'हे डाग पानांच्या कडांवर आहेत, संपूर्ण पानावर आहेत, की नवीन/जुन्या पानांवर आहेत?', quick: ['मुख्यतः कडांवर', 'संपूर्ण पानावर', 'पानांच्या खालच्या बाजूला'] },
    { topic: 'affected_plants_count', q: 'अंदाजे किती झाडांवर ही लक्षणे दिसत आहेत?', quick: ['१–५ झाडे', 'सुमारे १०–२० झाडे', '२५ पेक्षा जास्त झाडे'] },
    { topic: 'symptom_timeline', q: 'ही लक्षणे सर्वप्रथम कधी दिसली आणि ती अचानक आली की हळूहळू वाढली?', quick: ['२–३ दिवसांपूर्वी', 'सुमारे १ आठवड्यापूर्वी', 'दररोज वाढत आहेत'] },
    { topic: 'environmental_conditions', q: 'अलीकडे पाऊस किंवा हवामानात बदल झाला आहे का, आणि तुम्ही पाणी किती दिवसांनी देता?', quick: ['अलीकडे जोरदार पाऊस', 'कोरडे / उष्ण हवामान', 'दर ३–४ दिवसांनी पाणी'] },
    { topic: 'treatment_history', q: 'तुम्ही अलीकडे कोणतेही खत, फवारणी किंवा उपाय केले आहेत का?', quick: ['अजून कोणताही उपाय नाही', 'अलीकडे खत दिले', 'फवारणी केली पण फरक नाही'] },
  ],
}

const LOCAL_ASSISTANT_COPY = {
  mr: {
    title: 'CropGuard सहाय्यक',
    subtitle: 'अज्ञात किंवा अनिश्चित लक्षणांसाठी संवादात्मक तपासणी (मराठी / हिन्दी / English)',
    initialGreeting:
      'मॉडेलला या पिकाच्या लक्षणांची पूर्ण खात्री नाही. कृषी तज्ज्ञांना अचूक तपासणी करता यावी म्हणून कृपया काही छोटे प्रश्न व अधिक फोटो द्या.',
    guidance:
      'प्राथमिक सुरक्षित काळजी: रोगट पाने इतर निरोगी झाडांपासून वेगळी ठेवा आणि तज्ज्ञांच्या सल्ल्याशिवाय कोणतेही रासायनिक औषध फवारू नका.',
    placeholder: 'तुमचे उत्तर लिहा (उदा. पानांच्या कडा पिवळ्या होऊन वाळत आहेत)...',
    send: 'उत्तर पाठवा',
    skip: 'माहित नाही / पुढे जा',
    addPhotosTitle: 'अतिरिक्त फोटो जोडा (पर्यायी पण उपयुक्त)',
    photoPurposeLabel: 'फोटोचा प्रकार',
    photoDescPlaceholder: 'फोटोबद्दल थोडक्यात माहिती (पर्यायी)',
    uploadPhotoBtn: 'फोटो निवडा / काढा',
    locationTitle: 'शेताचे ठिकाण (पर्यायी)',
    districtPlaceholder: 'जिल्हा (उदा. पुणे)',
    talukaPlaceholder: 'तालुका',
    villagePlaceholder: 'गाव',
    gpsBtn: 'GPS लोकेशन जोडा',
    gpsAdded: 'GPS निर्देशांक जोडले',
    finishBtn: 'तपासणी पूर्ण करून तज्ज्ञांकडे पाठवा',
    offlineNote: 'सध्या ऑफलाइन आहात — तुमची सर्व माहिती व फोटो जतन केले आहेत आणि नेटवर्क मिळताच तज्ज्ञांकडे पाठवले जातील.',
    caseCreated: 'तपासणी केस नोंदवली गेली (Officer Review Queue मध्ये पाठवले):',
    statusLabel: 'स्थिती:',
  },
  hi: {
    title: 'CropGuard सहायक',
    subtitle: 'अज्ञात या अनिश्चित लक्षणों के लिए संवादात्मक जांच (मराठी / हिन्दी / English)',
    initialGreeting:
      'मॉडल को इस फसल की स्थिति पर पूरी तरह भरोसा नहीं है। कृषि विशेषज्ञ सही जांच कर सकें, इसके लिए कृपया कुछ छोटे सवालों के जवाब और अतिरिक्त फोटो दें।',
    guidance:
      'सुरक्षित प्रारंभिक देखभाल: प्रभावित पत्तों को स्वस्थ पौधों से दूर रखें और विशेषज्ञ की सलाह के बिना कोई रासायनिक दवा न छिड़कें।',
    placeholder: 'अपना उत्तर लिखें (जैसे पत्तों के किनारे पीले होकर सूख रहे हैं)...',
    send: 'उत्तर भेजें',
    skip: 'पता नहीं / आगे बढ़ें',
    addPhotosTitle: 'अतिरिक्त फोटो जोड़ें (वैकल्पिक लेकिन उपयोगी)',
    photoPurposeLabel: 'फोटो का प्रकार',
    photoDescPlaceholder: 'फोटो के बारे में संक्षिप्त जानकारी (वैकल्पिक)',
    uploadPhotoBtn: 'फोटो चुनें / लें',
    locationTitle: 'खेत का स्थान (वैकल्पिक)',
    districtPlaceholder: 'जिला (जैसे पुणे)',
    talukaPlaceholder: 'तहसील / तालुका',
    villagePlaceholder: 'गाँव',
    gpsBtn: 'GPS लोकेशन जोड़ें',
    gpsAdded: 'GPS निर्देशांक जोड़े गए',
    finishBtn: 'जांच पूरी कर विशेषज्ञ को भेजें',
    offlineNote: 'आप अभी ऑफलाइन हैं — आपकी जानकारी और फोटो सुरक्षित हैं और नेटवर्क आने पर विशेषज्ञ को भेजे जाएंगे।',
    caseCreated: 'जांच केस दर्ज किया गया (Officer Review Queue में भेजा गया):',
    statusLabel: 'स्थिति:',
  },
  en: {
    title: 'CropGuard Assistant',
    subtitle: 'Adaptive anomaly investigation for expert review (Marathi / Hindi / English)',
    initialGreeting:
      "I couldn't confidently identify the condition affecting your crop. I would like to ask you a few questions and collect additional photographs so an agricultural expert can examine it.",
    guidance:
      'Safe preliminary care: keep affected leaves away from healthy plants and do not apply chemical sprays until a local agriculture expert confirms the cause.',
    placeholder: 'Describe what you see in your own words...',
    send: 'Send reply',
    skip: "Don't know / Skip",
    addPhotosTitle: 'Add additional photographs (helpful for expert)',
    photoPurposeLabel: 'Photo purpose',
    photoDescPlaceholder: 'Short note about this photo (optional)',
    uploadPhotoBtn: 'Choose / Capture photo',
    locationTitle: 'Farm location (optional)',
    districtPlaceholder: 'District (e.g. Pune)',
    talukaPlaceholder: 'Taluka',
    villagePlaceholder: 'Village',
    gpsBtn: 'Attach GPS coordinates',
    gpsAdded: 'GPS coordinates attached',
    finishBtn: 'Complete & submit investigation',
    offlineNote: 'Currently offline — answers and photos are saved locally and will sync automatically when connected.',
    caseCreated: 'Investigation case submitted to Officer Review Queue:',
    statusLabel: 'Status:',
  },
}

export default function AssistantPanel({
  diagnosis,
  initialLanguage = 'mr',
  isOnline,
  photo = null,
  reportId = null,
}) {
  const [assistantLang, setAssistantLang] = useState(
    initialLanguage === 'en' ? 'en' : initialLanguage === 'hi' ? 'hi' : 'mr',
  )
  const copy = LOCAL_ASSISTANT_COPY[assistantLang] ?? LOCAL_ASSISTANT_COPY.mr
  const idempotencyKeyRef = useRef(createIdempotencyKey())

  const [caseId, setCaseId] = useState(null)
  const [investigationStatus, setInvestigationStatus] = useState('Information Collection In Progress')
  const [investigationComplete, setInvestigationComplete] = useState(false)
  const [collectedSlots, setCollectedSlots] = useState(() => {
    const cropName = diagnosis?.cropEn || diagnosis?.crop
    return cropName && !['unknown', 'other'].includes(String(cropName).toLowerCase())
      ? { crop_name: cropName }
      : {}
  })
  const [askedTopics, setAskedTopics] = useState(['symptoms_summary'])
  const [skippedTopics, setSkippedTopics] = useState([])
  const [currentTopic, setCurrentTopic] = useState('symptoms_summary')
  const [quickReplies, setQuickReplies] = useState(
    () => (OFFLINE_TOPICS[assistantLang] ?? OFFLINE_TOPICS.mr)[0].quick,
  )
  const [messages, setMessages] = useState(() => {
    const firstQ = (OFFLINE_TOPICS[assistantLang] ?? OFFLINE_TOPICS.mr)[0].q
    return [
      {
        role: 'assistant',
        text: `${copy.initialGreeting} ${firstQ}`,
        timestamp: new Date().toISOString(),
        topic: 'symptoms_summary',
      },
    ]
  })
  const [note, setNote] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')

  // Multi-image state
  const [selectedPurpose, setSelectedPurpose] = useState('close_up_leaf')
  const [photoDescription, setPhotoDescription] = useState('')
  const [attachedPhotos, setAttachedPhotos] = useState([])
  const [originalImageId, setOriginalImageId] = useState(null)

  // Location state (optional, never invented)
  const [district, setDistrict] = useState('')
  const [taluka, setTaluka] = useState('')
  const [village, setVillage] = useState('')
  const [coordinates, setCoordinates] = useState(null)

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

  // Store original photo blob locally once if available (never overwrite)
  useEffect(() => {
    let cancelled = false
    if (!photo?.blob) return undefined
    ;(async () => {
      try {
        const imgId = await storeInvestigationBlob(photo.blob, photo.blob.type || 'image/jpeg')
        if (!cancelled) setOriginalImageId(imgId)
      } catch {
        // Ignore storage errors in restricted environments
      }
    })()
    return () => {
      cancelled = true
    }
  }, [photo])

  function switchLanguage(nextLang) {
    setAssistantLang(nextLang)
    const topicList = OFFLINE_TOPICS[nextLang] ?? OFFLINE_TOPICS.mr
    const match = topicList.find((t) => t.topic === currentTopic) ?? topicList[0]
    setQuickReplies(match.quick)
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
          district: district || undefined,
          taluka: taluka || undefined,
          village: village || undefined,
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
      // IndexedDB unavailable in some unit test environments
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
      nextHistory.push({
        role: 'farmer',
        text: '(Skipped / Don\'t know)',
        timestamp: now,
        topic: currentTopic,
        skipped: true,
      })
    } else if (userMessage.trim()) {
      if (currentTopic) {
        nextSlots[currentTopic] = userMessage.trim()
        if (currentTopic === 'symptoms_summary') {
          nextSlots.symptoms_list = [...(nextSlots.symptoms_list || []), userMessage.trim()]
        }
      }
      nextHistory.push({
        role: 'farmer',
        text: userMessage.trim(),
        timestamp: now,
        topic: currentTopic || undefined,
      })
    }

    const topicList = OFFLINE_TOPICS[assistantLang] ?? OFFLINE_TOPICS.mr
    const done = new Set([...nextAsked, ...nextSkipped])
    const nextEntry = finalize ? null : topicList.find((t) => !done.has(t.topic) && !nextSlots[t.topic])

    const isDone = Boolean(finalize) || !nextEntry
    const nextTopicId = nextEntry ? nextEntry.topic : null
    if (nextTopicId && !nextAsked.includes(nextTopicId)) nextAsked.push(nextTopicId)

    const botText = isDone
      ? copy.offlineNote
      : nextEntry.q

    nextHistory.push({
      role: 'assistant',
      text: botText,
      timestamp: now,
      topic: nextTopicId || undefined,
    })

    setCollectedSlots(nextSlots)
    setSkippedTopics(nextSkipped)
    setAskedTopics(nextAsked)
    setCurrentTopic(nextTopicId)
    setQuickReplies(nextEntry ? nextEntry.quick : [])
    setMessages(nextHistory)
    if (isDone) {
      setInvestigationComplete(true)
      setInvestigationStatus('Awaiting Officer Review')
    }
    void persistOfflineState({
      collectedSlots: nextSlots,
      skippedTopics: nextSkipped,
      askedTopics: nextAsked,
      messages: nextHistory,
      investigationComplete: isDone,
      syncStatus: 'pending',
    })
  }

  async function sendTurn({ userMessage = '', skip = false, finalize = false }) {
    if (submitting) return
    if (!skip && !finalize && !userMessage.trim()) return

    setSubmitting(true)
    setError('')
    setNote('')

    if (!isOnline) {
      runOfflineAdaptiveTurn({ userMessage, skip, finalize })
      setSubmitting(false)
      return
    }

    const now = new Date().toISOString()
    const optimisticMessages = [...messages]
    if (skip && currentTopic) {
      optimisticMessages.push({
        role: 'farmer',
        text: '(Skipped / Don\'t know)',
        timestamp: now,
        topic: currentTopic,
        skipped: true,
      })
    } else if (userMessage.trim()) {
      optimisticMessages.push({
        role: 'farmer',
        text: userMessage.trim(),
        timestamp: now,
        topic: currentTopic || undefined,
      })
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
          district: district || null,
          taluka: taluka || null,
          village: village || null,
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
      setQuickReplies(Array.isArray(data.quick_replies) ? data.quick_replies : [])
      setInvestigationStatus(data.investigation_status || 'Information Collection In Progress')
      setInvestigationComplete(Boolean(data.investigation_complete))
      setMessages(nextHistory)

      // Upload original scan photo once if available and not yet uploaded
      if (nextCaseId && photo?.blob) {
        try {
          const fd = new FormData()
          fd.append('image', photo.blob, 'original-scan.jpg')
          fd.append('purpose', 'original_scan')
          await fetch(`${API_BASE}/field-cases/${nextCaseId}/images`, {
            method: 'POST',
            headers: { Authorization: `Bearer ${token}` },
            body: fd,
          })
        } catch {
          // Non-fatal; offline sync will retry if needed
        }
      }

      await persistOfflineState({
        caseId: nextCaseId,
        collectedSlots: data.collected_slots || collectedSlots,
        askedTopics: data.asked_topics || askedTopics,
        skippedTopics: data.skipped_topics || skippedTopics,
        messages: nextHistory,
        investigationComplete: Boolean(data.investigation_complete),
        syncStatus: 'synced',
      })
    } catch {
      runOfflineAdaptiveTurn({ userMessage, skip, finalize })
      setError(copy.offlineNote)
    } finally {
      setSubmitting(false)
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
      let imageId = localId
      try {
        imageId = await storeInvestigationBlob(file, file.type || 'image/jpeg')
      } catch {
        // Fallback if IndexedDB is unavailable
      }

      let uploaded = false
      if (isOnline && caseId) {
        try {
          const token = await getFarmerJwt(API_BASE)
          const fd = new FormData()
          fd.append('image', file, file.name || `${selectedPurpose}.jpg`)
          fd.append('purpose', selectedPurpose)
          if (photoDescription.trim()) {
            fd.append('description', photoDescription.trim())
          }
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

      const meta = {
        localId,
        imageId,
        purpose: selectedPurpose,
        description: photoDescription.trim() || undefined,
        previewUrl,
        uploaded,
        createdAt: new Date().toISOString(),
      }
      setAttachedPhotos((prev) => [...prev, meta])
      await appendInvestigationImageOffline(idempotencyKeyRef.current, {
        localId,
        imageId,
        purpose: selectedPurpose,
        description: photoDescription.trim() || undefined,
        uploaded,
        createdAt: meta.createdAt,
      })
    }
    setPhotoDescription('')
  }

  function handleAttachGps() {
    if (typeof navigator === 'undefined' || !navigator.geolocation) return
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setCoordinates({
          lat: Number(pos.coords.latitude.toFixed(6)),
          lng: Number(pos.coords.longitude.toFixed(6)),
          consented: true,
        })
      },
      () => {
        // Respect permission denial; never invent coordinates
      },
      { enableHighAccuracy: false, timeout: 6000 },
    )
  }

  return (
    <section
      aria-labelledby="cropguard-assistant-title"
      className="treatment-card"
      style={{ marginTop: 14 }}
    >
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
        <h2 id="cropguard-assistant-title" style={{ margin: 0, display: 'flex', alignItems: 'center', gap: 8 }}>
          <Bot aria-hidden="true" size={20} />
          {copy.title}
        </h2>
        <div role="group" aria-label="Assistant language" style={{ display: 'flex', gap: 6 }}>
          {[
            { code: 'mr', label: 'मराठी' },
            { code: 'hi', label: 'हिन्दी' },
            { code: 'en', label: 'EN' },
          ].map(({ code, label }) => (
            <button
              className="farmer-text-button"
              key={code}
              onClick={() => switchLanguage(code)}
              style={{
                padding: '4px 10px',
                borderRadius: 999,
                border: assistantLang === code ? '1px solid #166534' : '1px solid #cbd5e1',
                background: assistantLang === code ? '#dcfce7' : '#fff',
                fontWeight: assistantLang === code ? 700 : 500,
              }}
              type="button"
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      <p style={{ fontSize: 13, color: '#475569', marginTop: 6 }}>{copy.subtitle}</p>

      {/* Safe Preliminary Guidance */}
      <p style={{ fontSize: 13, background: '#f0fdf4', padding: '10px 12px', borderRadius: 10, color: '#166534', marginTop: 8 }}>
        <ShieldAlert aria-hidden="true" size={14} style={{ display: 'inline', marginRight: 6 }} />
        {copy.guidance}
      </p>

      {/* Adaptive Chat Transcript */}
      <div
        aria-live="polite"
        style={{
          marginTop: 10,
          display: 'grid',
          gap: 8,
          maxHeight: 260,
          overflowY: 'auto',
          padding: 10,
          borderRadius: 12,
          background: '#f8fafc',
          border: '1px solid #e2e8f0',
        }}
      >
        {messages.map((msg, idx) => {
          const isBot = msg.role === 'assistant'
          return (
            <div
              key={`${msg.timestamp}-${idx}`}
              style={{
                justifySelf: isBot ? 'start' : 'end',
                maxWidth: '88%',
                padding: '8px 12px',
                borderRadius: 12,
                fontSize: 13,
                lineHeight: 1.45,
                background: isBot ? '#ffffff' : '#dcfce7',
                color: '#0f172a',
                border: isBot ? '1px solid #e2e8f0' : '1px solid #86efac',
              }}
            >
              {msg.text}
            </div>
          )
        })}
      </div>

      {/* Quick Replies */}
      {!investigationComplete && quickReplies.length > 0 && (
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginTop: 8 }}>
          {quickReplies.map((qr) => (
            <button
              className="farmer-text-button"
              disabled={submitting}
              key={qr}
              onClick={() => sendTurn({ userMessage: qr })}
              style={{
                padding: '5px 10px',
                borderRadius: 999,
                border: '1px solid #cbd5e1',
                background: '#fff',
                fontSize: 12,
              }}
              type="button"
            >
              {qr}
            </button>
          ))}
        </div>
      )}

      {/* Farmer Input + Skip */}
      {!investigationComplete && (
        <form
          onSubmit={(e) => {
            e.preventDefault()
            sendTurn({ userMessage: note })
          }}
          style={{ marginTop: 10, display: 'grid', gap: 8 }}
        >
          <textarea
            aria-label={copy.placeholder}
            onChange={(e) => setNote(e.target.value)}
            placeholder={copy.placeholder}
            rows={2}
            style={{
              width: '100%',
              padding: 10,
              borderRadius: 10,
              border: '1px solid #cbd5e1',
              fontSize: 13,
            }}
            value={note}
          />
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <button
              className="farmer-action farmer-action--secondary"
              disabled={submitting || !note.trim()}
              style={{ flex: 1, minWidth: 140 }}
              type="submit"
            >
              <Send aria-hidden="true" size={16} />
              <span>{copy.send}</span>
            </button>
            <button
              className="farmer-text-button"
              disabled={submitting}
              onClick={() => sendTurn({ skip: true })}
              style={{
                padding: '8px 12px',
                borderRadius: 10,
                border: '1px solid #cbd5e1',
                display: 'inline-flex',
                alignItems: 'center',
                gap: 6,
                fontSize: 13,
              }}
              type="button"
            >
              <SkipForward aria-hidden="true" size={14} />
              {copy.skip}
            </button>
          </div>
        </form>
      )}

      {/* Multi-Image Collection */}
      <div style={{ marginTop: 12, padding: 10, borderRadius: 10, border: '1px dashed #94a3b8', background: '#fff' }}>
        <strong style={{ fontSize: 13, display: 'flex', alignItems: 'center', gap: 6 }}>
          <Camera aria-hidden="true" size={15} />
          {copy.addPhotosTitle}
        </strong>
        <div style={{ display: 'grid', gap: 8, marginTop: 8 }}>
          <select
            aria-label={copy.photoPurposeLabel}
            onChange={(e) => setSelectedPurpose(e.target.value)}
            style={{ padding: '7px 10px', borderRadius: 8, border: '1px solid #cbd5e1', fontSize: 13 }}
            value={selectedPurpose}
          >
            {PHOTO_PURPOSES.map((p) => (
              <option key={p.id} value={p.id}>
                {p[assistantLang] || p.en}
              </option>
            ))}
          </select>
          <input
            aria-label={copy.photoDescPlaceholder}
            onChange={(e) => setPhotoDescription(e.target.value)}
            placeholder={copy.photoDescPlaceholder}
            style={{ padding: '7px 10px', borderRadius: 8, border: '1px solid #cbd5e1', fontSize: 13 }}
            type="text"
            value={photoDescription}
          />
          <label
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 8,
              padding: '8px 12px',
              borderRadius: 10,
              background: '#f1f5f9',
              border: '1px solid #cbd5e1',
              cursor: 'pointer',
              fontSize: 13,
              fontWeight: 600,
            }}
          >
            <Camera aria-hidden="true" size={16} />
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
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 8 }}>
            {attachedPhotos.map((img) => {
              const purposeObj = PHOTO_PURPOSES.find((p) => p.id === img.purpose)
              return (
                <div
                  key={img.localId}
                  style={{
                    width: 84,
                    fontSize: 11,
                    border: '1px solid #e2e8f0',
                    borderRadius: 8,
                    padding: 4,
                    background: '#f8fafc',
                  }}
                >
                  {img.previewUrl && (
                    <img
                      alt={img.purpose}
                      src={img.previewUrl}
                      style={{ width: '100%', height: 56, objectFit: 'cover', borderRadius: 6 }}
                    />
                  )}
                  <div style={{ marginTop: 4, fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {purposeObj ? purposeObj[assistantLang] || purposeObj.en : img.purpose}
                  </div>
                </div>
              )
            })}
          </div>
        )}
      </div>

      {/* Optional Location */}
      <div style={{ marginTop: 10, padding: 10, borderRadius: 10, border: '1px solid #e2e8f0', background: '#fff' }}>
        <strong style={{ fontSize: 13, display: 'flex', alignItems: 'center', gap: 6 }}>
          <MapPin aria-hidden="true" size={15} />
          {copy.locationTitle}
        </strong>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6, marginTop: 8 }}>
          <input
            aria-label={copy.districtPlaceholder}
            onChange={(e) => setDistrict(e.target.value)}
            placeholder={copy.districtPlaceholder}
            style={{ padding: '6px 8px', borderRadius: 8, border: '1px solid #cbd5e1', fontSize: 12 }}
            type="text"
            value={district}
          />
          <input
            aria-label={copy.talukaPlaceholder}
            onChange={(e) => setTaluka(e.target.value)}
            placeholder={copy.talukaPlaceholder}
            style={{ padding: '6px 8px', borderRadius: 8, border: '1px solid #cbd5e1', fontSize: 12 }}
            type="text"
            value={taluka}
          />
          <input
            aria-label={copy.villagePlaceholder}
            onChange={(e) => setVillage(e.target.value)}
            placeholder={copy.villagePlaceholder}
            style={{ padding: '6px 8px', borderRadius: 8, border: '1px solid #cbd5e1', fontSize: 12 }}
            type="text"
            value={village}
          />
          <button
            className="farmer-text-button"
            onClick={handleAttachGps}
            style={{
              padding: '6px 8px',
              borderRadius: 8,
              border: '1px solid #cbd5e1',
              fontSize: 12,
              background: coordinates ? '#dcfce7' : '#f8fafc',
            }}
            type="button"
          >
            {coordinates ? `${copy.gpsAdded} (${coordinates.lat}, ${coordinates.lng})` : copy.gpsBtn}
          </button>
        </div>
      </div>

      {/* Finalize Investigation */}
      {!investigationComplete && (
        <button
          className="farmer-action farmer-action--primary"
          disabled={submitting}
          onClick={() => sendTurn({ finalize: true })}
          style={{ marginTop: 10, width: '100%' }}
          type="button"
        >
          <CheckCircle2 aria-hidden="true" size={16} />
          <span>{copy.finishBtn}</span>
        </button>
      )}

      {!isOnline && (
        <p className="farmer-offline-note" role="status" style={{ marginTop: 8 }}>
          {copy.offlineNote}
        </p>
      )}
      {error && (
        <p className="farmer-offline-note" role="status" style={{ marginTop: 8 }}>
          {error}
        </p>
      )}
      {(caseId || investigationComplete) && (
        <div
          role="status"
          style={{
            marginTop: 10,
            padding: '10px 12px',
            borderRadius: 10,
            background: '#e0f2fe',
            color: '#075985',
            fontSize: 13,
            fontWeight: 600,
          }}
        >
          <div>
            {copy.caseCreated} <strong>{caseId || 'Offline Pending Sync'}</strong>
          </div>
          <div style={{ fontSize: 12, marginTop: 4 }}>
            {copy.statusLabel} {investigationStatus}
          </div>
        </div>
      )}
    </section>
  )
}
