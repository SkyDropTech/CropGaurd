import { useState } from 'react'
import { Bot, Send, ShieldAlert } from 'lucide-react'

const API_BASE =
  (typeof import.meta !== 'undefined' && import.meta.env?.VITE_API_BASE_URL) ||
  'http://127.0.0.1:8000/api/v1'

const LOCAL_ASSISTANT_COPY = {
  mr: {
    title: 'CropGuard सहाय्यक',
    subtitle: 'अनिश्चित किंवा अज्ञात नमुन्यांसाठी मार्गदर्शन (मराठी / हिन्दी / English)',
    questionsTitle: 'कृपया ही माहिती तपासा:',
    questions: [
      'हे लक्षण पानांच्या वरच्या बाजूला आहे की खालच्या बाजूला?',
      'पानांवर पिवळे डाग, काळे ठिपके, की कीटकांचा प्रादुर्भाव दिसतो?',
      'हा त्रास किती दिवसांपासून आणि किती झाडांवर आहे?',
    ],
    guidance:
      'प्राथमिक सुरक्षित काळजी: रोगट पाने इतर निरोगी झाडांपासून वेगळी ठेवा आणि तज्ज्ञांच्या सल्ल्याशिवाय कोणतेही रासायनिक औषध फवारू नका.',
    placeholder: 'पानाची लक्षणे थोडक्यात लिहा...',
    submit: 'तज्ज्ञांकडे केस पाठवा',
    offlineNote: 'सध्या ऑफलाइन आहात — नेटवर्क मिळाल्यावर केस तज्ज्ञांकडे पाठवली जाईल.',
    caseCreated: 'अज्ञात-रोग केस नोंदवली गेली:',
  },
  hi: {
    title: 'CropGuard सहायक',
    subtitle: 'अनिश्चित या अज्ञात नमूनों के लिए मार्गदर्शन (मराठी / हिन्दी / English)',
    questionsTitle: 'कृपया इन बिंदुओं की जांच करें:',
    questions: [
      'क्या यह लक्षण पत्ते के ऊपरी हिस्से में है या निचले हिस्से में?',
      'क्या पत्तों पर पीले धब्बे, काले निशान या कीट दिखाई दे रहे हैं?',
      'यह समस्या कितने दिनों से और कितने पौधों में है?',
    ],
    guidance:
      'सुरक्षित प्रारंभिक देखभाल: प्रभावित पत्तों को स्वस्थ पौधों से दूर रखें और विशेषज्ञ की सलाह के बिना कोई रासायनिक दवा न छिड़कें।',
    placeholder: 'पत्ते के लक्षण संक्षेप में लिखें...',
    submit: 'विशेषज्ञ को केस भेजें',
    offlineNote: 'आप अभी ऑफलाइन हैं — नेटवर्क आने पर केस विशेषज्ञ को भेजा जाएगा।',
    caseCreated: 'अज्ञात-रोग केस दर्ज किया गया:',
  },
  en: {
    title: 'CropGuard Assistant',
    subtitle: 'Guidance for uncertain or unknown cases (Marathi / Hindi / English)',
    questionsTitle: 'Please check these symptoms:',
    questions: [
      'Are the symptoms on the upper or lower surface of the leaf?',
      'Do you see yellow spots, dark lesions, powdery coating, or insects?',
      'How many days ago did this start, and how many plants are affected?',
    ],
    guidance:
      'Safe preliminary care: keep affected leaves away from healthy plants and do not apply chemical sprays until a local agriculture expert confirms the cause.',
    placeholder: 'Describe leaf symptoms briefly...',
    submit: 'Create expert review case',
    offlineNote: 'Currently offline — case creation will sync when connected.',
    caseCreated: 'Unknown-disease case created:',
  },
}

export default function AssistantPanel({ diagnosis, initialLanguage = 'mr', isOnline }) {
  const [assistantLang, setAssistantLang] = useState(
    initialLanguage === 'en' ? 'en' : 'mr',
  )
  const [note, setNote] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [serverReply, setServerReply] = useState(null)
  const [error, setError] = useState('')

  const copy = LOCAL_ASSISTANT_COPY[assistantLang] ?? LOCAL_ASSISTANT_COPY.mr

  async function handleSubmit(event) {
    event.preventDefault()
    if (submitting) return
    setSubmitting(true)
    setError('')

    try {
      const tokenRes = await fetch(`${API_BASE}/auth/token`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ user_id: 'farmer-device-1', role: 'farmer' }),
      })
      if (!tokenRes.ok) throw new Error('Unable to authenticate assistant session.')
      const { access_token: token } = await tokenRes.json()

      const res = await fetch(`${API_BASE}/assistant/turn`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          language: assistantLang,
          crop_id: diagnosis?.cropEn || diagnosis?.crop || 'unknown',
          mobile_class_id: diagnosis?.classId || 'unknown',
          is_uncertain: Boolean(diagnosis?.isUncertain),
          disagreement_flagged: false,
          user_message: note,
        }),
      })
      if (!res.ok) throw new Error(`Assistant request failed (${res.status})`)
      const data = await res.json()
      setServerReply(data)
    } catch {
      setError(copy.offlineNote)
    } finally {
      setSubmitting(false)
    }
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
              onClick={() => setAssistantLang(code)}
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

      <div style={{ marginTop: 10 }}>
        <strong style={{ fontSize: 13 }}>{copy.questionsTitle}</strong>
        <ul style={{ margin: '6px 0 10px', paddingLeft: 18, fontSize: 13 }}>
          {(serverReply?.follow_up_questions ?? copy.questions).map((q) => (
            <li key={q}>{q}</li>
          ))}
        </ul>
      </div>

      <p style={{ fontSize: 13, background: '#f0fdf4', padding: '10px 12px', borderRadius: 10, color: '#166534' }}>
        <ShieldAlert aria-hidden="true" size={14} style={{ display: 'inline', marginRight: 6 }} />
        {serverReply?.safe_preliminary_guidance ?? copy.guidance}
      </p>

      <form onSubmit={handleSubmit} style={{ marginTop: 10, display: 'grid', gap: 8 }}>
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
        <button
          className="farmer-action farmer-action--secondary"
          disabled={submitting || !isOnline}
          type="submit"
        >
          <Send aria-hidden="true" size={16} />
          <span>{copy.submit}</span>
        </button>
      </form>

      {!isOnline && (
        <p className="farmer-offline-note" role="status">
          {copy.offlineNote}
        </p>
      )}
      {error && (
        <p className="farmer-offline-note" role="status">
          {error}
        </p>
      )}
      {serverReply?.created_case_id && (
        <p
          role="status"
          style={{
            marginTop: 10,
            padding: '10px 12px',
            borderRadius: 10,
            background: '#e0f2fe',
            color: '#075985',
            fontSize: 13,
            fontWeight: 700,
          }}
        >
          {copy.caseCreated} {serverReply.created_case_id}
        </p>
      )}
    </section>
  )
}
