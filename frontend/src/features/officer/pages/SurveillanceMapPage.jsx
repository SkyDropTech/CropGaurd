import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  AlertTriangle,
  CheckCircle2,
  Cpu,
  Filter,
  Leaf,
  MapPin,
  RefreshCw,
} from 'lucide-react'
import {
  CircleMarker,
  GeoJSON,
  MapContainer,
  Popup,
  ScaleControl,
  ZoomControl,
  useMap,
} from 'react-leaflet'
import { Badge, Card, PageHeader } from '../../../components/ui/index.jsx'
import { getCanonicalDiseaseLabel } from '../../../ml/plantVillageClasses.ts'
import { findTalukaForCoordinates } from '../geoUtils.ts'

const API_BASE =
  (typeof import.meta !== 'undefined' && import.meta.env?.VITE_API_BASE_URL) ||
  'http://127.0.0.1:8000/api/v1'

const SUPPORTED_CROPS = [
  'All',
  'Tomato',
  'Potato',
  'Banana',
  'Soybean',
  'Cotton',
  'Onion',
  'Sugarcane',
  'Pomegranate',
]

function MapAutoFit({ layerRef, selectedItem }) {
  const map = useMap()

  useEffect(() => {
    if (selectedItem && typeof selectedItem.lat === 'number' && typeof selectedItem.lng === 'number') {
      map.setView([selectedItem.lat, selectedItem.lng], 10, { animate: true })
      return
    }
    const geoJsonLayer = layerRef.current
    if (!geoJsonLayer) return
    const bounds = geoJsonLayer.getBounds()
    if (bounds.isValid()) {
      map.fitBounds(bounds, { padding: [12, 12], maxZoom: 6 })
    }
  }, [layerRef, map, selectedItem])

  return null
}

function normalizeSyncedReport(r) {
  const classId = r.mobile_prediction?.class_id
  const disease = getCanonicalDiseaseLabel(classId) ?? r.mobile_prediction?.disease ?? 'Unknown'
  const isHealthy = String(disease).toLowerCase().includes('healthy')
  const isFlagged = Boolean(
    r.hybrid_comparison?.disagreement_flagged || r.mobile_prediction?.is_uncertain,
  )
  return {
    uid: `rep-${r.server_report_id || r.client_report_id}`,
    kind: 'report',
    id: r.client_report_id || r.server_report_id,
    serverId: r.server_report_id || null,
    crop: r.mobile_prediction?.crop || 'Unknown',
    disease,
    classId: classId || 'unknown',
    confidence: Math.round(r.mobile_prediction?.confidence ?? 0),
    cloudCrop: r.cloud_prediction?.crop || null,
    cloudDisease: r.cloud_prediction?.disease || null,
    cloudConfidence:
      typeof r.cloud_prediction?.confidence === 'number'
        ? Math.round(r.cloud_prediction.confidence)
        : null,
    agreementStatus: r.hybrid_comparison?.agreement_status || 'unknown',
    modelVersion: r.mobile_prediction?.model_version || 'mobilenet_v3_small',
    farmerId: r.farmer_id || 'farmer',
    createdAt: r.created_at,
    lat: typeof r.latitude === 'number' ? r.latitude : null,
    lng: typeof r.longitude === 'number' ? r.longitude : null,
    category: isFlagged ? 'flagged' : isHealthy ? 'healthy' : 'diseased',
  }
}

function normalizeFieldCase(c) {
  const lat = typeof c.coordinates?.lat === 'number' ? c.coordinates.lat : null
  const lng = typeof c.coordinates?.lng === 'number' ? c.coordinates.lng : null
  const ai = c.ai_analysis
  return {
    uid: `case-${c.case_id}`,
    kind: 'anomaly',
    id: c.case_id,
    serverId: c.case_id,
    crop: c.verified_crop || c.crop_id || 'Unknown',
    disease: c.verified_disease || ai?.mobile_disease || 'Uncertain / Anomaly',
    classId: ai?.mobile_class_id || 'unknown',
    confidence:
      typeof ai?.mobile_confidence === 'number' ? Math.round(ai.mobile_confidence) : 0,
    cloudCrop: ai?.cloud_crop || null,
    cloudDisease: ai?.cloud_disease || null,
    cloudConfidence:
      typeof ai?.cloud_confidence === 'number' ? Math.round(ai.cloud_confidence) : null,
    agreementStatus: c.investigation_status || c.anomaly_reason,
    modelVersion: ai?.model_version || 'mobilenet_v3_small',
    farmerId: c.submitted_by || 'farmer',
    createdAt: c.created_at,
    lat,
    lng,
    category: 'flagged',
  }
}

function getMarkerColors(category) {
  if (category === 'healthy') {
    return { color: '#166534', fillColor: '#22c55e' }
  }
  if (category === 'flagged') {
    return { color: '#b45309', fillColor: '#f59e0b' }
  }
  return { color: '#991b1b', fillColor: '#ef4444' }
}

function formatDate(iso) {
  if (!iso) return 'Unavailable'
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return iso
  return d.toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })
}

export default function SurveillanceMapPage({ initialItems = undefined } = {}) {
  const [items, setItems] = useState(initialItems ?? [])
  const [loading, setLoading] = useState(initialItems === undefined)
  const [error, setError] = useState('')
  const [districtData, setDistrictData] = useState(null)
  const [cropFilter, setCropFilter] = useState('All')
  const [statusFilter, setStatusFilter] = useState('all')
  const [minConfidence, setMinConfidence] = useState(0)
  const [selectedUid, setSelectedUid] = useState(null)
  const layerRef = useRef(null)

  const fetchLiveDetections = useCallback(async () => {
    if (initialItems !== undefined) return
    setError('')
    try {
      const tokenRes = await fetch(`${API_BASE}/auth/token`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ user_id: 'officer-surveillance-1', role: 'officer' }),
      })
      if (!tokenRes.ok) throw new Error('Unable to authenticate officer session.')
      const { access_token: token } = await tokenRes.json()
      const headers = { Authorization: `Bearer ${token}` }

      const [reportsRes, casesRes] = await Promise.all([
        fetch(`${API_BASE}/reports`, { headers }),
        fetch(`${API_BASE}/field-cases`, { headers }),
      ])

      const reportsJson = reportsRes.ok ? await reportsRes.json() : []
      const casesJson = casesRes.ok ? await casesRes.json() : []

      const normalized = [
        ...(Array.isArray(reportsJson) ? reportsJson.map(normalizeSyncedReport) : []),
        ...(Array.isArray(casesJson) ? casesJson.map(normalizeFieldCase) : []),
      ]
      setItems(normalized)
    } catch {
      setError('Backend surveillance feed is unreachable. Start the FastAPI server to load live detections.')
    } finally {
      setLoading(false)
    }
  }, [initialItems])

  useEffect(() => {
    if (initialItems !== undefined) return undefined
    let active = true
    const run = async () => {
      try {
        const tokenRes = await fetch(`${API_BASE}/auth/token`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ user_id: 'officer-surveillance-1', role: 'officer' }),
        })
        if (!tokenRes.ok) throw new Error('Unable to authenticate officer session.')
        const { access_token: token } = await tokenRes.json()
        const headers = { Authorization: `Bearer ${token}` }
        const [reportsRes, casesRes] = await Promise.all([
          fetch(`${API_BASE}/reports`, { headers }),
          fetch(`${API_BASE}/field-cases`, { headers }),
        ])
        const reportsJson = reportsRes.ok ? await reportsRes.json() : []
        const casesJson = casesRes.ok ? await casesRes.json() : []
        if (!active) return
        setError('')
        setItems([
          ...(Array.isArray(reportsJson) ? reportsJson.map(normalizeSyncedReport) : []),
          ...(Array.isArray(casesJson) ? casesJson.map(normalizeFieldCase) : []),
        ])
      } catch {
        if (active) {
          setError('Backend surveillance feed is unreachable. Start the FastAPI server to load live detections.')
        }
      } finally {
        if (active) setLoading(false)
      }
    }
    void run()
    const timer = window.setInterval(() => {
      void run()
    }, 10000)
    return () => {
      active = false
      window.clearInterval(timer)
    }
  }, [initialItems])

  useEffect(() => {
    const controller = new AbortController()
    fetch('/data/maharashtra-talukas.geojson', { signal: controller.signal })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data?.type === 'FeatureCollection') setDistrictData(data)
      })
      .catch(() => {})
    return () => controller.abort()
  }, [])

  const filteredItems = useMemo(
    () =>
      items.filter((item) => {
        if (cropFilter !== 'All' && item.crop.toLowerCase() !== cropFilter.toLowerCase()) {
          return false
        }
        if (statusFilter !== 'all' && item.category !== statusFilter) {
          return false
        }
        if (item.confidence < minConfidence) {
          return false
        }
        return true
      }),
    [cropFilter, items, minConfidence, statusFilter],
  )

  const gpsItems = useMemo(
    () => filteredItems.filter((item) => typeof item.lat === 'number' && typeof item.lng === 'number'),
    [filteredItems],
  )

  const talukaCounts = useMemo(() => {
    const map = new Map()
    if (!districtData) return map
    for (const item of gpsItems) {
      const match = findTalukaForCoordinates(item.lat, item.lng, districtData)
      if (!match) continue
      const key = `${match.taluka} (${match.district})`
      const entry = map.get(key) || { total: 0, diseased: 0, flagged: 0, healthy: 0 }
      entry.total += 1
      if (item.category === 'diseased') entry.diseased += 1
      else if (item.category === 'flagged') entry.flagged += 1
      else entry.healthy += 1
      map.set(key, entry)
    }
    return map
  }, [districtData, gpsItems])

  const selectedItem = useMemo(
    () => filteredItems.find((i) => i.uid === selectedUid) || null,
    [filteredItems, selectedUid],
  )

  const stats = useMemo(
    () => ({
      total: filteredItems.length,
      gpsMapped: gpsItems.length,
      diseased: filteredItems.filter((i) => i.category === 'diseased').length,
      healthy: filteredItems.filter((i) => i.category === 'healthy').length,
      flagged: filteredItems.filter((i) => i.category === 'flagged').length,
    }),
    [filteredItems, gpsItems.length],
  )

  return (
    <div className="officer-section-page">
      <PageHeader
        eyebrow="Live Geo-Surveillance"
        title="Maharashtra Disease Surveillance Map"
        description="Real-time GPS-tagged crop disease detections synced from farmer devices, with mobile and cloud model accuracy."
        actions={
          <button
            className="cg-button cg-button--secondary cg-button--sm"
            onClick={() => {
              setLoading(true)
              void fetchLiveDetections()
            }}
            type="button"
          >
            <RefreshCw size={15} /> Refresh Map
          </button>
        }
      />

      {/* Summary Strip */}
      <div style={{ display: 'grid', gap: 10, gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', marginBottom: 14 }}>
        <Card style={{ padding: 12 }}>
          <div style={{ fontSize: 12, color: '#64748b' }}>Total Detections</div>
          <strong style={{ fontSize: 22, color: '#0f172a' }}>{stats.total}</strong>
        </Card>
        <Card style={{ padding: 12 }}>
          <div style={{ fontSize: 12, color: '#64748b' }}>GPS Pins on Map</div>
          <strong style={{ fontSize: 22, color: '#15803d' }}>{stats.gpsMapped}</strong>
        </Card>
        <Card style={{ padding: 12 }}>
          <div style={{ fontSize: 12, color: '#64748b' }}>Diseased Crops</div>
          <strong style={{ fontSize: 22, color: '#dc2626' }}>{stats.diseased}</strong>
        </Card>
        <Card style={{ padding: 12 }}>
          <div style={{ fontSize: 12, color: '#64748b' }}>Healthy Crops</div>
          <strong style={{ fontSize: 22, color: '#16a34a' }}>{stats.healthy}</strong>
        </Card>
        <Card style={{ padding: 12 }}>
          <div style={{ fontSize: 12, color: '#64748b' }}>Uncertain / Flagged</div>
          <strong style={{ fontSize: 22, color: '#d97706' }}>{stats.flagged}</strong>
        </Card>
      </div>

      {/* Filters */}
      <Card style={{ padding: 12, marginBottom: 14 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 13, fontWeight: 700 }}>
            <Filter size={15} /> Filters:
          </span>
          <select
            aria-label="Filter by crop"
            className="cg-input cg-select"
            onChange={(e) => setCropFilter(e.target.value)}
            style={{ width: 'auto', minWidth: 150 }}
            value={cropFilter}
          >
            {SUPPORTED_CROPS.map((c) => (
              <option key={c} value={c}>{c === 'All' ? 'All Crops' : c}</option>
            ))}
          </select>
          <select
            aria-label="Filter by status"
            className="cg-input cg-select"
            onChange={(e) => setStatusFilter(e.target.value)}
            style={{ width: 'auto', minWidth: 170 }}
            value={statusFilter}
          >
            <option value="all">All Statuses</option>
            <option value="diseased">Diseased Only</option>
            <option value="healthy">Healthy Only</option>
            <option value="flagged">Uncertain / Flagged</option>
          </select>
          <select
            aria-label="Minimum confidence"
            className="cg-input cg-select"
            onChange={(e) => setMinConfidence(Number(e.target.value))}
            style={{ width: 'auto', minWidth: 170 }}
            value={minConfidence}
          >
            <option value={0}>Any Confidence</option>
            <option value={70}>Confidence ≥ 70%</option>
            <option value={90}>Confidence ≥ 90%</option>
            <option value={93}>High Accuracy ≥ 93%</option>
          </select>
        </div>
      </Card>

      {error && (
        <Card className="officer-section-placeholder" style={{ marginBottom: 14 }}>
          <p role="alert">{error}</p>
        </Card>
      )}

      {/* Map + Details Grid */}
      <div style={{ display: 'grid', gap: 16, gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))' }}>
        <Card style={{ padding: 14, gridColumn: 'span 1' }}>
          <div style={{ height: 420, borderRadius: 12, overflow: 'hidden', border: '1px solid #d1e7d6' }}>
            <MapContainer
              center={[19.4, 75.6]}
              zoom={6}
              minZoom={5}
              maxZoom={15}
              zoomControl={false}
              scrollWheelZoom={true}
              style={{ width: '100%', height: '100%' }}
            >
              {districtData && (
                <GeoJSON
                  key={`surv-geo-${gpsItems.length}`}
                  ref={layerRef}
                  data={districtData}
                  style={(feature) => {
                    const p = feature?.properties
                    const key = p?.sdtname ? `${p.sdtname} (${p.dtname || ''})` : p?.district
                    const counts = talukaCounts.get(key)
                    let fillColor = '#f1f5f9'
                    let fillOpacity = 0.45
                    if (counts) {
                      if (counts.diseased > 0) {
                        fillColor = '#ef4444'
                        fillOpacity = 0.72
                      } else if (counts.flagged > 0) {
                        fillColor = '#f59e0b'
                        fillOpacity = 0.7
                      } else if (counts.healthy > 0) {
                        fillColor = '#22c55e'
                        fillOpacity = 0.65
                      }
                    }
                    return {
                      color: '#94a3b8',
                      fillColor,
                      fillOpacity,
                      weight: 0.7,
                    }
                  }}
                  onEachFeature={(feature, layer) => {
                    const p = feature.properties
                    const key = p?.sdtname ? `${p.sdtname} (${p.dtname || ''})` : p?.district
                    const counts = talukaCounts.get(key)
                    const label = counts
                      ? `${p.sdtname}, ${p.dtname}: ${counts.total} detection(s) (${counts.diseased} diseased, ${counts.flagged} flagged, ${counts.healthy} healthy)`
                      : `${p.sdtname}, ${p.dtname}: 0 detections`
                    layer.bindTooltip(label, { sticky: true })
                  }}
                />
              )}
              {gpsItems.map((item) => {
                const colors = getMarkerColors(item.category)
                const isSelected = item.uid === selectedUid
                return (
                  <CircleMarker
                    key={item.uid}
                    center={[item.lat, item.lng]}
                    radius={isSelected ? 11 : 8}
                    pathOptions={{
                      ...colors,
                      fillOpacity: 0.9,
                      weight: isSelected ? 3 : 2,
                    }}
                    eventHandlers={{
                      click: () => setSelectedUid(item.uid),
                    }}
                  >
                    <Popup>
                      <strong>{item.crop} — {item.disease}</strong>
                      <br />
                      Mobile Accuracy: {item.confidence}%
                      {item.cloudConfidence != null && (
                        <>
                          <br />
                          Cloud ({item.cloudDisease}): {item.cloudConfidence}%
                        </>
                      )}
                      <br />
                      GPS: {item.lat.toFixed(5)}, {item.lng.toFixed(5)}
                    </Popup>
                  </CircleMarker>
                )
              })}
              <MapAutoFit layerRef={layerRef} selectedItem={selectedItem} />
              <ZoomControl position="bottomleft" />
              <ScaleControl position="bottomleft" imperial={false} />
            </MapContainer>
          </div>
          <div style={{ display: 'flex', gap: 14, flexWrap: 'wrap', marginTop: 10, fontSize: 12 }}>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
              <i className="intensity-dot intensity-dot--critical" /> Diseased
            </span>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
              <i className="intensity-dot intensity-dot--high" /> Uncertain / Flagged
            </span>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
              <i className="intensity-dot intensity-dot--low" /> Healthy
            </span>
          </div>
        </Card>

        {/* Selected Detection Details + Live List */}
        <div style={{ display: 'grid', gap: 14, alignContent: 'start' }}>
          {selectedItem && (
            <Card style={{ padding: 16, border: '1.5px solid #15803d' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                <h3 style={{ margin: 0, display: 'flex', alignItems: 'center', gap: 8 }}>
                  <Cpu size={18} /> {selectedItem.crop} — {selectedItem.disease}
                </h3>
                <Badge tone={selectedItem.category === 'healthy' ? 'success' : selectedItem.category === 'flagged' ? 'warning' : 'danger'}>
                  {selectedItem.confidence}% confidence
                </Badge>
              </div>
              <dl style={{ display: 'grid', gridTemplateColumns: '130px 1fr', gap: '6px 10px', fontSize: 13, marginTop: 12, marginBottom: 0 }}>
                <dt style={{ color: '#64748b' }}>Record ID</dt><dd style={{ margin: 0, fontWeight: 600 }}>{selectedItem.id}</dd>
                <dt style={{ color: '#64748b' }}>Class ID</dt><dd style={{ margin: 0 }}>{selectedItem.classId}</dd>
                <dt style={{ color: '#64748b' }}>Mobile AI</dt><dd style={{ margin: 0 }}>{selectedItem.disease} ({selectedItem.confidence}%)</dd>
                <dt style={{ color: '#64748b' }}>Cloud AI</dt>
                <dd style={{ margin: 0 }}>
                  {selectedItem.cloudDisease
                    ? `${selectedItem.cloudDisease} (${selectedItem.cloudConfidence ?? 0}%)`
                    : 'Not evaluated'}
                </dd>
                <dt style={{ color: '#64748b' }}>Hybrid Status</dt><dd style={{ margin: 0 }}>{selectedItem.agreementStatus}</dd>
                <dt style={{ color: '#64748b' }}>GPS Location</dt>
                <dd style={{ margin: 0 }}>
                  {selectedItem.lat != null && selectedItem.lng != null
                    ? `${selectedItem.lat.toFixed(5)}, ${selectedItem.lng.toFixed(5)}`
                    : 'Unavailable'}
                </dd>
                <dt style={{ color: '#64748b' }}>Farmer ID</dt><dd style={{ margin: 0 }}>{selectedItem.farmerId}</dd>
                <dt style={{ color: '#64748b' }}>Model</dt><dd style={{ margin: 0 }}>{selectedItem.modelVersion}</dd>
                <dt style={{ color: '#64748b' }}>Timestamp</dt><dd style={{ margin: 0 }}>{formatDate(selectedItem.createdAt)}</dd>
              </dl>
            </Card>
          )}

          <Card style={{ padding: 14 }}>
            <h3 style={{ margin: '0 0 10px', fontSize: 15 }}>
              Detected Crops &amp; Locations ({filteredItems.length})
            </h3>
            {loading ? (
              <p style={{ fontSize: 13, color: '#64748b' }}>Loading live detections…</p>
            ) : filteredItems.length === 0 ? (
              <p style={{ fontSize: 13, color: '#64748b', margin: 0 }}>
                0 detections match the current filter. Save a crop report with GPS location in the Farmer portal to plot it on the map.
              </p>
            ) : (
              <div style={{ display: 'grid', gap: 8, maxHeight: 320, overflowY: 'auto' }}>
                {filteredItems.map((item) => (
                  <button
                    key={item.uid}
                    onClick={() => setSelectedUid(item.uid)}
                    style={{
                      textAlign: 'left',
                      padding: 10,
                      borderRadius: 10,
                      border: item.uid === selectedUid ? '1.5px solid #15803d' : '1px solid #e2e8f0',
                      background: item.uid === selectedUid ? '#f0fdf4' : '#ffffff',
                      cursor: 'pointer',
                      display: 'grid',
                      gap: 4,
                    }}
                    type="button"
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                      <strong style={{ fontSize: 13, display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                        {item.category === 'healthy' ? (
                          <CheckCircle2 size={14} color="#16a34a" />
                        ) : item.category === 'flagged' ? (
                          <AlertTriangle size={14} color="#d97706" />
                        ) : (
                          <Leaf size={14} color="#dc2626" />
                        )}
                        {item.crop} — {item.disease}
                      </strong>
                      <span style={{ fontSize: 12, fontWeight: 700, color: '#0f172a' }}>
                        {item.confidence}%
                      </span>
                    </div>
                    <div style={{ fontSize: 11, color: '#475569', display: 'flex', gap: 10, flexWrap: 'wrap' }}>
                      <span>{item.id}</span>
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 3 }}>
                        <MapPin size={11} />
                        {item.lat != null && item.lng != null
                          ? `${item.lat.toFixed(4)}, ${item.lng.toFixed(4)}`
                          : 'No GPS'}
                      </span>
                    </div>
                  </button>
                ))}
              </div>
            )}
          </Card>
        </div>
      </div>
    </div>
  )
}
