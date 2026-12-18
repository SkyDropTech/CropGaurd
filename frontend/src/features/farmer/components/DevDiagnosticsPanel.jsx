import { useEffect, useState } from 'react'
import { useFarmer } from '../useFarmer.js'

const API_BASE =
  (typeof import.meta !== 'undefined' && import.meta.env?.VITE_API_BASE_URL) ||
  'http://127.0.0.1:8000/api/v1'

function isDiagnosticsEnabled() {
  return Boolean(
    import.meta.env?.DEV || import.meta.env?.VITE_ENABLE_DIAGNOSTICS === 'true',
  )
}

export default function DevDiagnosticsPanel({ forceEnable = false } = {}) {
  const { diagnosis, isOnline, lastSyncSummary, pendingSyncCount } = useFarmer()
  const [modelMeta, setModelMeta] = useState(null)
  const [cloudHealth, setCloudHealth] = useState('checking')
  const [swStatus, setSwStatus] = useState('unsupported')

  const enabled = forceEnable || isDiagnosticsEnabled()

  useEffect(() => {
    if (!enabled) return undefined
    let cancelled = false

    fetch('/models/mobilenetv3_plantvillage_int8.meta.json')
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!cancelled) setModelMeta(data)
      })
      .catch(() => {
        if (!cancelled) setModelMeta(null)
      })

    fetch(`${API_BASE}/health`)
      .then((res) => {
        if (!cancelled) setCloudHealth(res.ok ? 'reachable' : `http-${res.status}`)
      })
      .catch(() => {
        if (!cancelled) setCloudHealth('unreachable')
      })

    if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
      navigator.serviceWorker
        .getRegistrations()
        .then((regs) => {
          if (!cancelled) {
            if (navigator.serviceWorker.controller) {
              setSwStatus(`active (${regs.length} reg)`)
            } else {
              setSwStatus(`registered (${regs.length} reg)`)
            }
          }
        })
        .catch(() => {
          if (!cancelled) setSwStatus('error')
        })
    }

    return () => {
      cancelled = true
    }
  }, [enabled])

  if (!enabled) return null

  const idbAvailable = typeof indexedDB !== 'undefined'

  return (
    <section
      aria-label="Developer diagnostics"
      style={{
        marginTop: 20,
        padding: 14,
        borderRadius: 14,
        border: '1px dashed #94a3b8',
        background: '#f8fafc',
        fontSize: 12,
      }}
    >
      <strong style={{ display: 'block', marginBottom: 8 }}>
        Dev Diagnostics (non-production)
      </strong>
      <dl style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '6px 12px', margin: 0 }}>
        <div>
          <dt>Network</dt>
          <dd>{isOnline ? 'online' : 'offline'}</dd>
        </div>
        <div>
          <dt>Mobile model</dt>
          <dd>
            {modelMeta
              ? `${modelMeta.architecture} (trained=${String(modelMeta.trained_checkpoint)}, T=${modelMeta.temperature ?? 1})`
              : 'unavailable'}
          </dd>
        </div>
        <div>
          <dt>Cloud API</dt>
          <dd>{cloudHealth}</dd>
        </div>
        <div>
          <dt>Service Worker</dt>
          <dd>{swStatus}</dd>
        </div>
        <div>
          <dt>IndexedDB</dt>
          <dd>{idbAvailable ? 'available' : 'unavailable'}</dd>
        </div>
        <div>
          <dt>Pending sync</dt>
          <dd>{pendingSyncCount}</dd>
        </div>
        <div>
          <dt>Last inference</dt>
          <dd>{diagnosis?.inferenceSource || diagnosis?.modelVersion || 'none'}</dd>
        </div>
        <div>
          <dt>Last sync</dt>
          <dd>
            {lastSyncSummary
              ? `confirmed=${lastSyncSummary.confirmed}, failed=${lastSyncSummary.failed}`
              : 'none'}
          </dd>
        </div>
      </dl>
    </section>
  )
}
