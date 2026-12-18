import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  ArrowLeft,
  Bot,
  Calendar,
  Camera,
  CheckCircle2,
  ClipboardList,
  CloudRain,
  Cpu,
  Eye,
  Image as ImageIcon,
  MapPin,
  RefreshCw,
  Search,
  ShieldCheck,
  Sprout,
  Stethoscope,
} from 'lucide-react'
import { Badge, Card, Modal, PageHeader } from '../../../components/ui/index.jsx'

const API_BASE =
  (typeof import.meta !== 'undefined' && import.meta.env?.VITE_API_BASE_URL) ||
  'http://127.0.0.1:8000/api/v1'

const STATUS_OPTIONS = [
  'All',
  'New Anomaly',
  'Information Collection In Progress',
  'Awaiting Officer Review',
  'Under Expert Review',
  'Additional Information Requested',
  'Verified',
  'Unresolved',
]

const OUTCOME_OPTIONS = [
  { value: 'known_disease', label: 'Confirm an existing known disease' },
  { value: 'unknown_disease', label: 'Mark as unknown / unclassified disease' },
  { value: 'non_disease_issue', label: 'Identify a non-disease issue (nutrient / water / pest)' },
  { value: 'additional_info_requested', label: 'Request additional information from farmer' },
  { value: 'insufficient_evidence', label: 'Mark as insufficient evidence' },
]

const PURPOSE_LABELS = {
  original_scan: 'Original AI Scan',
  close_up_leaf: 'Close-up of Affected Leaf',
  entire_plant: 'Entire Plant',
  leaf_underside: 'Underside of Leaf',
  another_plant: 'Another Affected Plant',
  field_distribution: 'Field Distribution',
  other: 'Additional Photo',
}

function getStatusTone(statusText) {
  if (statusText === 'Verified' || statusText === 'expert_verified') return 'success'
  if (statusText === 'Unresolved' || statusText === 'rejected') return 'danger'
  if (statusText === 'Additional Information Requested') return 'warning'
  return 'warning'
}

function formatDate(iso) {
  if (!iso) return 'Unavailable'
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return iso
  return d.toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })
}

function unavailable(val) {
  if (val === null || val === undefined || val === '') return 'Unavailable'
  return String(val)
}

async function getExpertToken() {
  const tokenRes = await fetch(`${API_BASE}/auth/token`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ user_id: 'expert-officer-1', role: 'expert' }),
  })
  if (!tokenRes.ok) throw new Error('Unable to authenticate expert session.')
  const { access_token: token } = await tokenRes.json()
  return token
}

function CaseMediaImage({ caseId, objectKey, alt, onEnlarge, style }) {
  const [src, setSrc] = useState('')
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    if (!caseId || !objectKey) return undefined
    let active = true
    let blobUrl = ''
    ;(async () => {
      try {
        const token = await getExpertToken()
        const url = `${API_BASE}/field-cases/${encodeURIComponent(caseId)}/media?object_key=${encodeURIComponent(objectKey)}`
        const res = await fetch(url, { headers: { Authorization: `Bearer ${token}` } })
        if (!res.ok) throw new Error('Media load failed')
        const blob = await res.blob()
        blobUrl = URL.createObjectURL(blob)
        if (active) setSrc(blobUrl)
      } catch {
        if (active) setFailed(true)
      }
    })()
    return () => {
      active = false
      if (blobUrl) URL.revokeObjectURL(blobUrl)
    }
  }, [caseId, objectKey])

  if (failed) {
    return (
      <div style={{ padding: 16, borderRadius: 8, background: '#f1f5f9', color: '#64748b', fontSize: 12 }}>
        Image unavailable
      </div>
    )
  }
  if (!src) {
    return (
      <div style={{ padding: 16, borderRadius: 8, background: '#f8fafc', color: '#64748b', fontSize: 12 }}>
        Loading image…
      </div>
    )
  }
  return (
    <button
      onClick={() => onEnlarge?.(src, alt)}
      style={{ border: 'none', padding: 0, background: 'transparent', cursor: 'zoom-in', width: '100%' }}
      type="button"
    >
      <img
        alt={alt}
        src={src}
        style={{ width: '100%', borderRadius: 8, objectFit: 'cover', ...style }}
      />
    </button>
  )
}

function CoordinateMiniMap({ coordinates }) {
  if (!coordinates || typeof coordinates.lat !== 'number' || typeof coordinates.lng !== 'number') {
    return <p style={{ fontSize: 13, color: '#64748b', margin: 0 }}>GPS coordinates: Unavailable (not provided or not consented).</p>
  }
  // Maharashtra bounding box approx: lat 15.6..22.1, lng 72.6..80.9
  const normX = Math.max(8, Math.min(92, ((coordinates.lng - 72.6) / (80.9 - 72.6)) * 100))
  const normY = Math.max(8, Math.min(92, 100 - ((coordinates.lat - 15.6) / (22.1 - 15.6)) * 100))

  return (
    <div style={{ display: 'grid', gap: 8 }}>
      <div style={{ fontSize: 13 }}>
        <strong>Coordinates:</strong> {coordinates.lat.toFixed(5)}, {coordinates.lng.toFixed(5)}
      </div>
      <svg
        aria-label="Farm coordinate location"
        viewBox="0 0 100 60"
        style={{ width: '100%', maxWidth: 280, height: 130, background: '#f0fdf4', border: '1px solid #bbf7d0', borderRadius: 10 }}
      >
        <line x1="0" y1="30" x2="100" y2="30" stroke="#dcfce7" strokeWidth="0.8" />
        <line x1="50" y1="0" x2="50" y2="60" stroke="#dcfce7" strokeWidth="0.8" />
        <circle cx={normX} cy={(normY * 60) / 100} r="4" fill="#15803d" />
        <circle cx={normX} cy={(normY * 60) / 100} r="8" fill="#15803d" fillOpacity="0.2" />
      </svg>
    </div>
  )
}

export default function ReviewQueuePage() {
  const [cases, setCases] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [statusFilter, setStatusFilter] = useState('All')
  const [searchQuery, setSearchQuery] = useState('')
  const [selectedCaseId, setSelectedCaseId] = useState(null)

  // Verification form state
  const [verifying, setVerifying] = useState(false)
  const [outcome, setOutcome] = useState('known_disease')
  const [verifiedCrop, setVerifiedCrop] = useState('')
  const [verifiedDisease, setVerifiedDisease] = useState('')
  const [expertObservations, setExpertObservations] = useState('')
  const [recommendedNextSteps, setRecommendedNextSteps] = useState('')
  const [advisoryApproved, setAdvisoryApproved] = useState(false)

  // Lightbox modal state
  const [enlargedImage, setEnlargedImage] = useState(null)

  const fetchCases = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const token = await getExpertToken()
      const res = await fetch(`${API_BASE}/field-cases`, {
        headers: { Authorization: `Bearer ${token}` },
      })
      if (!res.ok) throw new Error(`Failed to load field cases (${res.status})`)
      const data = await res.json()
      setCases(Array.isArray(data) ? data : [])
    } catch {
      setError('Backend review queue is unreachable. Start the FastAPI server to review field cases.')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    let active = true
    ;(async () => {
      try {
        const token = await getExpertToken()
        const res = await fetch(`${API_BASE}/field-cases`, {
          headers: { Authorization: `Bearer ${token}` },
        })
        if (!res.ok) throw new Error(`Failed to load field cases (${res.status})`)
        const data = await res.json()
        if (active) setCases(Array.isArray(data) ? data : [])
      } catch {
        if (active) {
          setError('Backend review queue is unreachable. Start the FastAPI server to review field cases.')
        }
      } finally {
        if (active) setLoading(false)
      }
    })()
    return () => {
      active = false
    }
  }, [])

  const selectedCase = useMemo(
    () => cases.find((c) => c.case_id === selectedCaseId) || null,
    [cases, selectedCaseId],
  )

  function openInvestigation(item) {
    setSelectedCaseId(item.case_id)
    setOutcome(item.verification_outcome || 'known_disease')
    setVerifiedCrop(item.verified_crop || item.crop_id || '')
    setVerifiedDisease(item.verified_disease || '')
    setExpertObservations(item.expert_observations || '')
    setRecommendedNextSteps(item.recommended_next_steps || '')
    setAdvisoryApproved(Boolean(item.advisory_approved))
  }

  const filteredCases = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    return cases.filter((item) => {
      const invStatus = item.investigation_status || (item.verification_status === 'expert_verified' ? 'Verified' : 'Awaiting Officer Review')
      if (statusFilter !== 'All' && invStatus !== statusFilter) return false
      if (!q) return true
      return (
        item.case_id.toLowerCase().includes(q) ||
        (item.crop_id || '').toLowerCase().includes(q) ||
        (item.district || '').toLowerCase().includes(q) ||
        (item.village || '').toLowerCase().includes(q)
      )
    })
  }, [cases, searchQuery, statusFilter])

  async function handleStatusChange(caseId, nextStatus) {
    try {
      const token = await getExpertToken()
      const res = await fetch(`${API_BASE}/field-cases/${caseId}/status`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ investigation_status: nextStatus }),
      })
      if (!res.ok) throw new Error('Status update failed')
      const updated = await res.json()
      setCases((prev) => prev.map((c) => (c.case_id === updated.case_id ? updated : c)))
    } catch {
      setError('Unable to update investigation status.')
    }
  }

  async function handleVerifySubmit(event) {
    event.preventDefault()
    if (!selectedCase || verifying) return
    const diseaseValue =
      verifiedDisease.trim() ||
      (outcome === 'additional_info_requested'
        ? 'Additional Information Requested'
        : outcome === 'insufficient_evidence'
          ? 'Insufficient Evidence'
          : '')
    if (!diseaseValue) return

    setVerifying(true)
    setError('')
    try {
      const token = await getExpertToken()
      const res = await fetch(`${API_BASE}/field-cases/${selectedCase.case_id}/verify`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          verified_crop: verifiedCrop.trim() || selectedCase.crop_id || 'unknown',
          verified_disease: diseaseValue,
          advisory_approved: advisoryApproved,
          verification_outcome: outcome,
          expert_observations: expertObservations.trim() || null,
          recommended_next_steps: recommendedNextSteps.trim() || null,
          reviewer_notes: expertObservations.trim() || null,
        }),
      })
      if (!res.ok) throw new Error('Verification failed')
      const updated = await res.json()
      setCases((prev) => prev.map((c) => (c.case_id === updated.case_id ? updated : c)))
    } catch {
      setError('Unable to submit expert verification.')
    } finally {
      setVerifying(false)
    }
  }

  // DETAILED INVESTIGATION VIEW
  if (selectedCase) {
    const invStatus =
      selectedCase.investigation_status ||
      (selectedCase.verification_status === 'expert_verified' ? 'Verified' : 'Awaiting Officer Review')
    const ai = selectedCase.ai_analysis
    const env = selectedCase.environmental_conditions
    const trt = selectedCase.treatment_history

    return (
      <div className="officer-section-page">
        <PageHeader
          eyebrow="Anomaly Investigation Detail"
          title={`${selectedCase.case_id} · ${selectedCase.crop_id}`}
          description={`Submitted ${formatDate(selectedCase.created_at)} · Priority: ${(selectedCase.priority || 'normal').toUpperCase()}`}
          actions={
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <button
                className="cg-button cg-button--secondary cg-button--sm"
                onClick={() => setSelectedCaseId(null)}
                type="button"
              >
                <ArrowLeft size={15} /> Back to Queue
              </button>
              <select
                aria-label="Update investigation status"
                className="cg-input cg-select"
                onChange={(e) => handleStatusChange(selectedCase.case_id, e.target.value)}
                style={{ width: 'auto', minWidth: 210 }}
                value={invStatus}
              >
                {STATUS_OPTIONS.filter((s) => s !== 'All').map((st) => (
                  <option key={st} value={st}>
                    {st}
                  </option>
                ))}
              </select>
            </div>
          }
        />

        {error && (
          <Card className="officer-section-placeholder">
            <p role="alert">{error}</p>
          </Card>
        )}

        <div style={{ display: 'grid', gap: 16, gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))' }}>
          {/* 1. Case Overview */}
          <Card style={{ padding: 18 }}>
            <h3 style={{ margin: '0 0 10px', display: 'flex', alignItems: 'center', gap: 8 }}>
              <ClipboardList size={18} /> 1. Case Overview
            </h3>
            <dl style={{ display: 'grid', gridTemplateColumns: '130px 1fr', gap: '6px 10px', fontSize: 13, margin: 0 }}>
              <dt style={{ color: '#64748b' }}>Case ID</dt><dd style={{ margin: 0, fontWeight: 600 }}>{selectedCase.case_id}</dd>
              <dt style={{ color: '#64748b' }}>Crop Name</dt><dd style={{ margin: 0 }}>{unavailable(selectedCase.crop_id)}</dd>
              <dt style={{ color: '#64748b' }}>Farmer ID</dt><dd style={{ margin: 0 }}>{unavailable(selectedCase.submitted_by)}</dd>
              <dt style={{ color: '#64748b' }}>Contact</dt><dd style={{ margin: 0 }}>{unavailable(selectedCase.farmer_contact)}</dd>
              <dt style={{ color: '#64748b' }}>Location</dt>
              <dd style={{ margin: 0 }}>
                {[selectedCase.village, selectedCase.taluka, selectedCase.district].filter(Boolean).join(', ') || 'Unavailable'}
              </dd>
              <dt style={{ color: '#64748b' }}>Submitted</dt><dd style={{ margin: 0 }}>{formatDate(selectedCase.created_at)}</dd>
              <dt style={{ color: '#64748b' }}>Status</dt>
              <dd style={{ margin: 0 }}><Badge tone={getStatusTone(invStatus)}>{invStatus}</Badge></dd>
              <dt style={{ color: '#64748b' }}>Priority</dt>
              <dd style={{ margin: 0 }}>
                <Badge tone={selectedCase.priority === 'high' ? 'danger' : 'neutral'}>
                  {(selectedCase.priority || 'normal').toUpperCase()}
                </Badge>
              </dd>
            </dl>
          </Card>

          {/* 2. Original AI Analysis */}
          <Card style={{ padding: 18 }}>
            <h3 style={{ margin: '0 0 10px', display: 'flex', alignItems: 'center', gap: 8 }}>
              <Cpu size={18} /> 2. Original AI Analysis
            </h3>
            <div style={{ display: 'grid', gap: 10 }}>
              {selectedCase.original_image_key ? (
                <CaseMediaImage
                  alt="Original AI scan"
                  caseId={selectedCase.case_id}
                  objectKey={selectedCase.original_image_key}
                  onEnlarge={(src, alt) => setEnlargedImage({ src, alt })}
                  style={{ maxHeight: 180 }}
                />
              ) : (
                <div style={{ padding: 12, borderRadius: 8, background: '#f8fafc', fontSize: 12, color: '#64748b' }}>
                  Original image: Unavailable
                </div>
              )}
              <dl style={{ display: 'grid', gridTemplateColumns: '140px 1fr', gap: '6px 10px', fontSize: 13, margin: 0 }}>
                <dt style={{ color: '#64748b' }}>AI Prediction</dt>
                <dd style={{ margin: 0 }}>
                  {ai ? `${unavailable(ai.mobile_crop)} — ${unavailable(ai.mobile_disease)} (${ai.mobile_class_id || 'unknown'})` : 'Unavailable'}
                </dd>
                <dt style={{ color: '#64748b' }}>Confidence</dt>
                <dd style={{ margin: 0 }}>
                  {ai?.mobile_confidence != null ? `${ai.mobile_confidence}% (Uncertain: ${ai.is_uncertain ? 'Yes' : 'No'})` : 'Unavailable'}
                </dd>
                <dt style={{ color: '#64748b' }}>Anomaly Reason</dt>
                <dd style={{ margin: 0 }}>{unavailable(selectedCase.anomaly_reason)}</dd>
                <dt style={{ color: '#64748b' }}>Model Version</dt>
                <dd style={{ margin: 0 }}>{unavailable(ai?.model_version)}</dd>
              </dl>
            </div>
          </Card>

          {/* 3. Farmer's Crop Information */}
          <Card style={{ padding: 18 }}>
            <h3 style={{ margin: '0 0 10px', display: 'flex', alignItems: 'center', gap: 8 }}>
              <Sprout size={18} /> 3. Farmer&apos;s Crop Information
            </h3>
            <dl style={{ display: 'grid', gridTemplateColumns: '130px 1fr', gap: '6px 10px', fontSize: 13, margin: 0 }}>
              <dt style={{ color: '#64748b' }}>Crop Variety</dt><dd style={{ margin: 0 }}>{unavailable(selectedCase.crop_variety)}</dd>
              <dt style={{ color: '#64748b' }}>Growth Stage</dt>
              <dd style={{ margin: 0 }}>{unavailable(selectedCase.growth_stage || selectedCase.structured_answers?.growth_stage)}</dd>
              <dt style={{ color: '#64748b' }}>Planting Info</dt><dd style={{ margin: 0 }}>{unavailable(selectedCase.planting_date)}</dd>
            </dl>
          </Card>

          {/* 4. Symptoms and Observations */}
          <Card style={{ padding: 18 }}>
            <h3 style={{ margin: '0 0 10px', display: 'flex', alignItems: 'center', gap: 8 }}>
              <Stethoscope size={18} /> 4. Symptoms & Observations
            </h3>
            <dl style={{ display: 'grid', gridTemplateColumns: '140px 1fr', gap: '6px 10px', fontSize: 13, margin: 0 }}>
              <dt style={{ color: '#64748b' }}>Reported Symptoms</dt>
              <dd style={{ margin: 0 }}>
                {selectedCase.symptoms?.length
                  ? selectedCase.symptoms.join('; ')
                  : unavailable(selectedCase.notes)}
              </dd>
              <dt style={{ color: '#64748b' }}>Leaf Location</dt>
              <dd style={{ margin: 0 }}>{unavailable(selectedCase.structured_answers?.symptom_location)}</dd>
              <dt style={{ color: '#64748b' }}>Progression</dt>
              <dd style={{ margin: 0 }}>{unavailable(selectedCase.structured_answers?.symptom_progression)}</dd>
              <dt style={{ color: '#64748b' }}>Affected Plants</dt>
              <dd style={{ margin: 0 }}>{unavailable(selectedCase.affected_plants_count)}</dd>
              <dt style={{ color: '#64748b' }}>Field Spread</dt>
              <dd style={{ margin: 0 }}>{unavailable(selectedCase.field_spread)}</dd>
              <dt style={{ color: '#64748b' }}>Timeline</dt>
              <dd style={{ margin: 0 }}>{unavailable(selectedCase.symptom_timeline)}</dd>
            </dl>
          </Card>

          {/* 5. Additional Evidence */}
          <Card style={{ padding: 18, gridColumn: '1 / -1' }}>
            <h3 style={{ margin: '0 0 10px', display: 'flex', alignItems: 'center', gap: 8 }}>
              <ImageIcon size={18} /> 5. Additional Evidence ({selectedCase.additional_images?.length || 0} photos)
            </h3>
            {selectedCase.additional_images?.length ? (
              <div style={{ display: 'grid', gap: 12, gridTemplateColumns: 'repeat(auto-fill, minmax(180px, 1fr))' }}>
                {selectedCase.additional_images.map((img) => (
                  <div key={img.image_id} style={{ border: '1px solid #e2e8f0', borderRadius: 10, padding: 8, background: '#fff' }}>
                    <CaseMediaImage
                      alt={PURPOSE_LABELS[img.purpose] || img.purpose}
                      caseId={selectedCase.case_id}
                      objectKey={img.object_key}
                      onEnlarge={(src, alt) => setEnlargedImage({ src, alt })}
                      style={{ height: 130 }}
                    />
                    <div style={{ marginTop: 6, fontSize: 12, fontWeight: 700 }}>
                      {PURPOSE_LABELS[img.purpose] || img.purpose}
                    </div>
                    <div style={{ fontSize: 12, color: '#475569' }}>
                      {img.description || 'No description'}
                    </div>
                    <div style={{ fontSize: 11, color: '#64748b', marginTop: 2 }}>
                      {formatDate(img.uploaded_at)}
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <p style={{ fontSize: 13, color: '#64748b', margin: 0 }}>No additional photographs uploaded.</p>
            )}
          </Card>

          {/* 6. Environmental & Treatment History */}
          <Card style={{ padding: 18 }}>
            <h3 style={{ margin: '0 0 10px', display: 'flex', alignItems: 'center', gap: 8 }}>
              <CloudRain size={18} /> 6. Environmental & Treatment History
            </h3>
            <dl style={{ display: 'grid', gridTemplateColumns: '140px 1fr', gap: '6px 10px', fontSize: 13, margin: 0 }}>
              <dt style={{ color: '#64748b' }}>Rainfall / Weather</dt>
              <dd style={{ margin: 0 }}>{unavailable(env?.recent_rainfall || env?.unusual_weather)}</dd>
              <dt style={{ color: '#64748b' }}>Irrigation</dt>
              <dd style={{ margin: 0 }}>{unavailable(env?.irrigation_frequency)}</dd>
              <dt style={{ color: '#64748b' }}>Fertilizer / Spray</dt>
              <dd style={{ margin: 0 }}>{unavailable(env?.recent_fertilizer_or_pesticide)}</dd>
              <dt style={{ color: '#64748b' }}>Prior Treatment</dt>
              <dd style={{ margin: 0 }}>{unavailable(trt?.tried_treatment || trt?.product_or_practice)}</dd>
              <dt style={{ color: '#64748b' }}>Treatment Outcome</dt>
              <dd style={{ margin: 0 }}>{unavailable(trt?.outcome)}</dd>
            </dl>
          </Card>

          {/* 8. Location */}
          <Card style={{ padding: 18 }}>
            <h3 style={{ margin: '0 0 10px', display: 'flex', alignItems: 'center', gap: 8 }}>
              <MapPin size={18} /> 8. Farm Location
            </h3>
            <dl style={{ display: 'grid', gridTemplateColumns: '110px 1fr', gap: '6px 10px', fontSize: 13, margin: '0 0 10px' }}>
              <dt style={{ color: '#64748b' }}>District</dt><dd style={{ margin: 0 }}>{unavailable(selectedCase.district)}</dd>
              <dt style={{ color: '#64748b' }}>Taluka</dt><dd style={{ margin: 0 }}>{unavailable(selectedCase.taluka)}</dd>
              <dt style={{ color: '#64748b' }}>Village</dt><dd style={{ margin: 0 }}>{unavailable(selectedCase.village)}</dd>
            </dl>
            <CoordinateMiniMap coordinates={selectedCase.coordinates} />
          </Card>

          {/* 7. Chatbot Investigation Summary */}
          <Card style={{ padding: 18, gridColumn: '1 / -1' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap', marginBottom: 10 }}>
              <h3 style={{ margin: 0, display: 'flex', alignItems: 'center', gap: 8 }}>
                <Bot size={18} /> 7. Chatbot Investigation Summary
              </h3>
              <Badge tone="neutral">AI-Generated Summary</Badge>
            </div>
            <p style={{ fontSize: 13, background: '#f8fafc', padding: 12, borderRadius: 8, border: '1px solid #e2e8f0', margin: '0 0 12px' }}>
              {selectedCase.ai_summary || 'AI-generated summary unavailable.'}
            </p>
            {selectedCase.missing_information?.length > 0 && (
              <p style={{ fontSize: 12, color: '#64748b', margin: '0 0 12px' }}>
                <strong>Missing / Skipped Information:</strong> {selectedCase.missing_information.join(', ')}
              </p>
            )}
            <strong style={{ fontSize: 13 }}>Conversation Transcript</strong>
            {selectedCase.conversation_history?.length ? (
              <div style={{ display: 'grid', gap: 6, marginTop: 8, maxHeight: 240, overflowY: 'auto' }}>
                {selectedCase.conversation_history.map((turn, idx) => (
                  <div
                    key={`${turn.timestamp}-${idx}`}
                    style={{
                      padding: '8px 10px',
                      borderRadius: 8,
                      fontSize: 12,
                      background: turn.role === 'assistant' ? '#f1f5f9' : '#f0fdf4',
                      border: '1px solid #e2e8f0',
                    }}
                  >
                    <strong>{turn.role === 'assistant' ? 'CropGuard Assistant' : 'Farmer'}:</strong> {turn.text}
                  </div>
                ))}
              </div>
            ) : (
              <p style={{ fontSize: 13, color: '#64748b', marginTop: 6 }}>No conversation transcript recorded.</p>
            )}
          </Card>

          {/* 9. Human Verification */}
          <Card style={{ padding: 18, gridColumn: '1 / -1' }}>
            <h3 style={{ margin: '0 0 12px', display: 'flex', alignItems: 'center', gap: 8 }}>
              <ShieldCheck size={18} /> 9. Human Verification (Saved Separately from AI Prediction)
            </h3>
            <form onSubmit={handleVerifySubmit} style={{ display: 'grid', gap: 12 }}>
              <div style={{ display: 'grid', gap: 12, gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))' }}>
                <label style={{ display: 'grid', gap: 4, fontSize: 13 }}>
                  <span>Verification Outcome</span>
                  <select
                    className="cg-input cg-select"
                    onChange={(e) => setOutcome(e.target.value)}
                    value={outcome}
                  >
                    {OUTCOME_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>{opt.label}</option>
                    ))}
                  </select>
                </label>
                <label style={{ display: 'grid', gap: 4, fontSize: 13 }}>
                  <span>Verified Crop</span>
                  <input
                    className="cg-input"
                    onChange={(e) => setVerifiedCrop(e.target.value)}
                    placeholder="e.g. Tomato"
                    required
                    type="text"
                    value={verifiedCrop}
                  />
                </label>
                <label style={{ display: 'grid', gap: 4, fontSize: 13 }}>
                  <span>Final Verified Diagnosis / Classification</span>
                  <input
                    className="cg-input"
                    onChange={(e) => setVerifiedDisease(e.target.value)}
                    placeholder="e.g. Magnesium Deficiency / Unknown Fungal Blight"
                    required={outcome !== 'additional_info_requested' && outcome !== 'insufficient_evidence'}
                    type="text"
                    value={verifiedDisease}
                  />
                </label>
              </div>
              <div style={{ display: 'grid', gap: 12, gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))' }}>
                <label style={{ display: 'grid', gap: 4, fontSize: 13 }}>
                  <span>Expert Observations</span>
                  <textarea
                    className="cg-input"
                    onChange={(e) => setExpertObservations(e.target.value)}
                    placeholder="Clinical notes, lesion characteristics, differential observations..."
                    rows={3}
                    value={expertObservations}
                  />
                </label>
                <label style={{ display: 'grid', gap: 4, fontSize: 13 }}>
                  <span>Recommended Next Steps (for Farmer / Field Officer)</span>
                  <textarea
                    className="cg-input"
                    onChange={(e) => setRecommendedNextSteps(e.target.value)}
                    placeholder="Safe agronomic guidance, field visit, or lab sampling..."
                    rows={3}
                    value={recommendedNextSteps}
                  />
                </label>
              </div>
              <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13 }}>
                <input
                  checked={advisoryApproved}
                  onChange={(e) => setAdvisoryApproved(e.target.checked)}
                  type="checkbox"
                />
                <span>Approve verified guidance for farmer advisory display</span>
              </label>
              <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
                <button
                  className="cg-button cg-button--primary cg-button--md"
                  disabled={verifying}
                  type="submit"
                >
                  <ShieldCheck size={16} /> {verifying ? 'Saving…' : 'Save Human Verification'}
                </button>
                {selectedCase.verified_by && (
                  <span style={{ fontSize: 13, color: '#166534', fontWeight: 600 }}>
                    Last verified by {selectedCase.verified_by} on {formatDate(selectedCase.verified_at)} ({selectedCase.verified_disease})
                  </span>
                )}
              </div>
            </form>
          </Card>
        </div>

        <Modal
          onClose={() => setEnlargedImage(null)}
          open={Boolean(enlargedImage)}
          title={enlargedImage?.alt || 'Evidence Photograph'}
        >
          {enlargedImage && (
            <img
              alt={enlargedImage.alt}
              src={enlargedImage.src}
              style={{ width: '100%', maxHeight: '75vh', objectFit: 'contain', borderRadius: 8 }}
            />
          )}
        </Modal>
      </div>
    )
  }

  // REVIEW QUEUE LIST VIEW
  return (
    <div className="officer-section-page">
      <PageHeader
        eyebrow="Expert Verification"
        title="Review Queue"
        description="Inspect anomaly investigations, farmer symptom transcripts, and multi-photo field evidence before human verification."
        actions={
          <button
            className="cg-button cg-button--secondary cg-button--sm"
            onClick={fetchCases}
            type="button"
          >
            <RefreshCw size={15} /> Refresh
          </button>
        }
      />

      <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', marginBottom: 14 }}>
        <div style={{ position: 'relative', flex: 1, minWidth: 220 }}>
          <Search size={15} style={{ position: 'absolute', left: 10, top: 11, color: '#64748b' }} />
          <input
            aria-label="Search cases"
            className="cg-input"
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search by Case ID, crop, district, or village..."
            style={{ paddingLeft: 32 }}
            type="text"
            value={searchQuery}
          />
        </div>
        <select
          aria-label="Filter by investigation status"
          className="cg-input cg-select"
          onChange={(e) => setStatusFilter(e.target.value)}
          style={{ width: 'auto', minWidth: 220 }}
          value={statusFilter}
        >
          {STATUS_OPTIONS.map((st) => (
            <option key={st} value={st}>
              {st === 'All' ? 'All Statuses' : st}
            </option>
          ))}
        </select>
      </div>

      {error && (
        <Card className="officer-section-placeholder">
          <p role="alert">{error}</p>
        </Card>
      )}

      {!loading && !error && filteredCases.length === 0 && (
        <Card className="officer-section-placeholder">
          <CheckCircle2 size={24} />
          <h2>No matching anomaly cases</h2>
          <p>Uncertain scans, model disagreements, and farmer anomaly investigations will appear here.</p>
        </Card>
      )}

      <div style={{ display: 'grid', gap: 12 }}>
        {filteredCases.map((item) => {
          const invStatus =
            item.investigation_status ||
            (item.verification_status === 'expert_verified' ? 'Verified' : 'Awaiting Officer Review')
          const photoCount =
            (item.original_image_key ? 1 : 0) + (item.additional_images?.length || 0)
          const locationText =
            [item.village, item.district].filter(Boolean).join(', ') || 'Location unavailable'

          return (
            <Card key={item.case_id} style={{ padding: 16 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12, flexWrap: 'wrap' }}>
                <div style={{ display: 'grid', gap: 4 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                    <strong style={{ fontSize: 15 }}>{item.case_id}</strong>
                    <span>· {item.crop_id}</span>
                    <Badge tone={getStatusTone(invStatus)}>{invStatus}</Badge>
                    <Badge tone={item.priority === 'high' ? 'danger' : 'neutral'}>
                      Priority: {(item.priority || 'normal').toUpperCase()}
                    </Badge>
                  </div>
                  <div style={{ display: 'flex', gap: 14, flexWrap: 'wrap', fontSize: 12, color: '#475569' }}>
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                      <MapPin size={13} /> {locationText}
                    </span>
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                      <Calendar size={13} /> {formatDate(item.created_at)}
                    </span>
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                      <Camera size={13} /> {photoCount} {photoCount === 1 ? 'photo' : 'photos'}
                    </span>
                  </div>
                  <p style={{ fontSize: 13, color: '#334155', margin: '4px 0 0' }}>
                    <strong>Reason:</strong> {item.anomaly_reason}
                    {item.notes ? ` · "${item.notes}"` : ''}
                  </p>
                </div>

                <button
                  className="cg-button cg-button--primary cg-button--sm"
                  onClick={() => openInvestigation(item)}
                  type="button"
                >
                  <Eye size={15} /> Open Investigation
                </button>
              </div>
            </Card>
          )
        })}
      </div>
    </div>
  )
}
