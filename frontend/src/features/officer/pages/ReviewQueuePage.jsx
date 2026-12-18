import { useCallback, useEffect, useState } from 'react'
import { CheckCircle2, RefreshCw, ShieldCheck } from 'lucide-react'
import { Badge, Card, PageHeader } from '../../../components/ui/index.jsx'

const API_BASE =
  (typeof import.meta !== 'undefined' && import.meta.env?.VITE_API_BASE_URL) ||
  'http://127.0.0.1:8000/api/v1'

export default function ReviewQueuePage() {
  const [cases, setCases] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [verifyingId, setVerifyingId] = useState('')
  const [draftDisease, setDraftDisease] = useState({})

  const fetchCases = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const tokenRes = await fetch(`${API_BASE}/auth/token`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ user_id: 'expert-officer-1', role: 'expert' }),
      })
      if (!tokenRes.ok) throw new Error('Unable to authenticate expert session.')
      const { access_token: token } = await tokenRes.json()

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
    let cancelled = false
    ;(async () => {
      try {
        const tokenRes = await fetch(`${API_BASE}/auth/token`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ user_id: 'expert-officer-1', role: 'expert' }),
        })
        if (!tokenRes.ok) throw new Error('Unable to authenticate expert session.')
        const { access_token: token } = await tokenRes.json()

        const res = await fetch(`${API_BASE}/field-cases`, {
          headers: { Authorization: `Bearer ${token}` },
        })
        if (!res.ok) throw new Error(`Failed to load field cases (${res.status})`)
        const data = await res.json()
        if (!cancelled) {
          setCases(Array.isArray(data) ? data : [])
        }
      } catch {
        if (!cancelled) {
          setError('Backend review queue is unreachable. Start the FastAPI server to review field cases.')
        }
      } finally {
        if (!cancelled) {
          setLoading(false)
        }
      }
    })()
    return () => {
      cancelled = true
    }
  }, [])

  async function handleVerify(item) {
    const disease = (draftDisease[item.case_id] || item.verified_disease || '').trim()
    if (!disease) return
    setVerifyingId(item.case_id)
    try {
      const tokenRes = await fetch(`${API_BASE}/auth/token`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ user_id: 'expert-officer-1', role: 'expert' }),
      })
      const { access_token: token } = await tokenRes.json()

      const res = await fetch(`${API_BASE}/field-cases/${item.case_id}/verify`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          verified_crop: item.crop_id,
          verified_disease: disease,
          advisory_approved: true,
        }),
      })
      if (!res.ok) throw new Error('Verification failed')
      const updated = await res.json()
      setCases((prev) => prev.map((c) => (c.case_id === updated.case_id ? updated : c)))
    } catch {
      setError('Unable to submit expert verification.')
    } finally {
      setVerifyingId('')
    }
  }

  return (
    <div className="officer-section-page">
      <PageHeader
        eyebrow="Expert Verification"
        title="Review Queue"
        description="Verify unknown-disease and disagreement cases before they enter the trusted knowledge base or training set."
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

      {error && (
        <Card className="officer-section-placeholder">
          <p role="alert">{error}</p>
        </Card>
      )}

      {!loading && !error && cases.length === 0 && (
        <Card className="officer-section-placeholder">
          <CheckCircle2 size={24} />
          <h2>No pending field cases</h2>
          <p>Uncertain scans, model disagreements, and unsupported Maharashtra crop cases will appear here.</p>
        </Card>
      )}

      <div style={{ display: 'grid', gap: 12 }}>
        {cases.map((item) => {
          const isVerified = item.verification_status === 'expert_verified'
          return (
            <Card key={item.case_id} style={{ padding: 16 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                <div>
                  <strong>{item.case_id}</strong> · <span>{item.crop_id}</span>
                  <p style={{ fontSize: 13, color: '#475569', margin: '4px 0 0' }}>
                    Reason: {item.anomaly_reason} {item.notes ? `· "${item.notes}"` : ''}
                  </p>
                </div>
                <Badge tone={isVerified ? 'success' : 'warning'}>
                  {isVerified ? 'Expert verified (training-eligible)' : 'Pending expert review'}
                </Badge>
              </div>

              {!isVerified ? (
                <div style={{ display: 'flex', gap: 8, marginTop: 12, flexWrap: 'wrap' }}>
                  <input
                    aria-label={`Verified disease for ${item.case_id}`}
                    onChange={(e) =>
                      setDraftDisease((prev) => ({ ...prev, [item.case_id]: e.target.value }))
                    }
                    placeholder="Enter verified disease label (e.g., Soybean Rust)"
                    style={{
                      flex: 1,
                      minWidth: 220,
                      padding: '8px 10px',
                      borderRadius: 8,
                      border: '1px solid #cbd5e1',
                    }}
                    type="text"
                    value={draftDisease[item.case_id] ?? ''}
                  />
                  <button
                    className="cg-button cg-button--primary cg-button--sm"
                    disabled={verifyingId === item.case_id || !(draftDisease[item.case_id] || '').trim()}
                    onClick={() => handleVerify(item)}
                    type="button"
                  >
                    <ShieldCheck size={15} /> Verify & Approve
                  </button>
                </div>
              ) : (
                <p style={{ fontSize: 13, color: '#166534', marginTop: 10, fontWeight: 600 }}>
                  Verified as: {item.verified_disease} (by {item.verified_by})
                </p>
              )}
            </Card>
          )
        })}
      </div>
    </div>
  )
}
