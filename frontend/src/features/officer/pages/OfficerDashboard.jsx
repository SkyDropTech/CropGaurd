import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  AlertTriangle,
  ArrowDownToLine,
  ArrowRight,
  ArrowUpRight,
  Bug,
  Camera,
  CheckCircle2,
  FileText,
  Layers,
  Leaf,
  MapPin,
  Megaphone,
  TrendingUp,
  UserRoundPlus,
} from 'lucide-react'
import {
  CartesianGrid,
  Cell,
  Label,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import {
  CircleMarker,
  GeoJSON,
  MapContainer,
  Popup,
  ScaleControl,
  ZoomControl,
  useMap,
} from 'react-leaflet'
import { Link, useNavigate } from 'react-router-dom'
import { Badge, Card, PageHeader } from '../../../components/ui/index.jsx'
import { getCanonicalDiseaseLabel } from '../../../ml/plantVillageClasses.ts'
import { findTalukaForCoordinates } from '../geoUtils.ts'
import leafPhoto from '../../../assets/sample-tomato-leaf.png'

const CHART_PALETTE = ['#16a34a', '#f5c542', '#3b9df5', '#8b5cf6', '#f97316', '#94a3b8']

function MapBounds({ layerRef, selectedDistrict }) {
  const map = useMap()

  useEffect(() => {
    const geoJsonLayer = layerRef.current
    if (!geoJsonLayer) return

    let selectedLayer
    geoJsonLayer.eachLayer((layer) => {
      const p = layer.feature?.properties
      const key = p?.sdtname ? `${p.sdtname} (${p.dtname || ''})` : p?.district
      if (key === selectedDistrict) selectedLayer = layer
    })

    const bounds = selectedLayer?.getBounds() ?? geoJsonLayer.getBounds()
    if (bounds.isValid()) {
      map.fitBounds(bounds, { padding: [12, 12], maxZoom: selectedDistrict ? 10 : 6 })
    }
  }, [layerRef, map, selectedDistrict])

  return null
}

function getTalukaKey(props) {
  return props?.sdtname ? `${props.sdtname} (${props.dtname || ''})` : (props?.district || '')
}

function DistrictIntensityMap({ reportList = [], talukaData = null, loadError = '' }) {
  const [selectedTaluka, setSelectedTaluka] = useState('')
  const layerRef = useRef(null)
  const talukas = talukaData?.features ?? []

  const selectedFeature = talukas.find(
    (feature) => getTalukaKey(feature.properties) === selectedTaluka,
  )

  const gpsReports = useMemo(
    () =>
      reportList.filter(
        (r) => typeof r.latitude === 'number' && typeof r.longitude === 'number',
      ),
    [reportList],
  )

  const talukaCounts = useMemo(() => {
    const map = new Map()
    if (!talukaData) return map
    for (const r of gpsReports) {
      const match = findTalukaForCoordinates(r.latitude, r.longitude, talukaData)
      if (!match) continue
      const key = `${match.taluka} (${match.district})`
      const row = resolveSyncedReportRow(r)
      const isHealthy = String(row.disease).toLowerCase().includes('healthy')
      const entry = map.get(key) || { total: 0, diseased: 0, flagged: 0, healthy: 0 }
      entry.total += 1
      if (row.flagged) entry.flagged += 1
      else if (isHealthy) entry.healthy += 1
      else entry.diseased += 1
      map.set(key, entry)
    }
    return map
  }, [gpsReports, talukaData])

  const styleTaluka = useCallback(
    (feature) => {
      const key = getTalukaKey(feature.properties)
      const selected = key === selectedTaluka
      const counts = talukaCounts.get(key)
      let fillColor = '#f1f5f9'
      let fillOpacity = 0.55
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
      if (selected) {
        fillOpacity = 0.88
      }
      return {
        color: selected ? '#064e3b' : '#cbd5e1',
        fillColor,
        fillOpacity,
        opacity: 1,
        weight: selected ? 2 : 0.7,
      }
    },
    [selectedTaluka, talukaCounts],
  )

  const handleEachTaluka = useCallback(
    (feature, layer) => {
      const p = feature.properties
      const key = getTalukaKey(p)
      const counts = talukaCounts.get(key)
      const summary = counts
        ? `${p.sdtname}, ${p.dtname}: ${counts.total} report(s) (${counts.diseased} diseased, ${counts.flagged} flagged, ${counts.healthy} healthy)`
        : `${p.sdtname}, ${p.dtname}: 0 reports`
      layer.bindTooltip(summary, { sticky: true })
      layer.on('click', () => setSelectedTaluka(key))
    },
    [talukaCounts],
  )

  if (loadError) return <div className="officer-map-message officer-map-message--error" role="alert">{loadError}</div>
  if (!talukaData) return <div className="officer-map-message" role="status">Loading 360 Maharashtra taluka boundaries…</div>

  return (
    <div className="officer-map-layout">
      <div className="officer-map-visual">
        <MapContainer
          center={[19.4, 75.6]}
          zoom={6}
          minZoom={5}
          maxZoom={11}
          zoomControl={false}
          scrollWheelZoom={false}
          className="officer-leaflet-map"
        >
          <GeoJSON
            key={`${selectedTaluka}-${gpsReports.length}`}
            ref={layerRef}
            data={talukaData}
            style={styleTaluka}
            onEachFeature={handleEachTaluka}
          />
          {gpsReports.map((r) => {
            const row = resolveSyncedReportRow(r, talukaData)
            const isHealthy = String(row.disease).toLowerCase().includes('healthy')
            return (
              <CircleMarker
                key={row.id}
                center={[r.latitude, r.longitude]}
                radius={7}
                pathOptions={{
                  color: isHealthy ? '#166534' : '#991b1b',
                  fillColor: isHealthy ? '#22c55e' : '#ef4444',
                  fillOpacity: 0.95,
                  weight: 2,
                }}
              >
                <Popup>
                  <strong>{row.crop} — {row.disease}</strong>
                  <br />
                  Taluka: {row.taluka}, {row.district}
                  <br />
                  Confidence: {row.confidence}%
                  <br />
                  GPS: {r.latitude.toFixed(4)}, {r.longitude.toFixed(4)}
                </Popup>
              </CircleMarker>
            )
          })}
          <MapBounds layerRef={layerRef} selectedDistrict={selectedTaluka} />
          <ZoomControl position="bottomleft" />
          <ScaleControl position="bottomleft" imperial={false} />
        </MapContainer>
        <div className="officer-map-legend" aria-label="Map marker legend">
          <strong>TALUKA DETECTIONS ({gpsReports.length})</strong>
          <span><i className="intensity-dot intensity-dot--critical" />Diseased taluka</span>
          <span><i className="intensity-dot intensity-dot--high" />Flagged / uncertain</span>
          <span><i className="intensity-dot intensity-dot--low" />Healthy taluka</span>
        </div>
      </div>
      <div className="officer-map-footer">
        <div className="officer-map-selection" aria-live="polite">
          {selectedFeature ? (
            <>
              <span className="officer-map-selection-icon"><MapPin size={16} /></span>
              <span><strong>{selectedTaluka}</strong><small>{talukaCounts.get(selectedTaluka)?.total || 0} report(s) in this taluka</small></span>
            </>
          ) : (
            <span className="officer-map-hint">
              {gpsReports.length > 0
                ? `${gpsReports.length} report(s) mapped to exact Maharashtra talukas.`
                : '0 detections plotted yet. Upload a crop image with location to color its taluka.'}
            </span>
          )}
        </div>
        <label className="officer-map-select">
          <span className="visually-hidden">Select a taluka</span>
          <select value={selectedTaluka} onChange={(event) => setSelectedTaluka(event.target.value)}>
            <option value="">Select taluka</option>
            {talukas.map((feature) => {
              const key = getTalukaKey(feature.properties)
              return (
                <option key={feature.properties.sdtcode11 || key} value={key}>
                  {key}
                </option>
              )
            })}
          </select>
        </label>
      </div>
      <p className="officer-map-source">
        Maharashtra Sub-District / Taluka boundaries (360 talukas). Only affected talukas are colored.
      </p>
    </div>
  )
}

function MetricCard({ icon: Icon, label, value, note, tone, to }) {
  return (
    <Link className={`officer-metric officer-metric--${tone}`} to={to}>
      <span className="officer-metric-icon"><Icon size={20} aria-hidden="true" /></span>
      <span className="officer-metric-copy">
        <strong>{value}</strong>
        <span>{label}</span>
        {note && <small>{note}</small>}
      </span>
    </Link>
  )
}

function TrendCard({ rows }) {
  const trendData = useMemo(() => {
    if (rows.length === 0) return [{ day: 'Today', reports: 0 }]
    const byDay = new Map()
    for (const r of rows) {
      const d = new Date(r.date)
      const label = Number.isNaN(d.getTime())
        ? String(r.date).slice(0, 10)
        : d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short' })
      byDay.set(label, (byDay.get(label) || 0) + 1)
    }
    return Array.from(byDay.entries()).map(([day, reports]) => ({ day, reports }))
  }, [rows])

  return (
    <Card className="officer-widget">
      <div className="officer-widget-header">
        <div><h2>Report Trend</h2><p>Live submissions by date</p></div>
        <Badge tone="success"><TrendingUp size={13} /> {rows.length} total</Badge>
      </div>
      <div className="officer-chart officer-chart--trend">
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={trendData} margin={{ top: 12, right: 8, left: -18, bottom: 0 }}>
            <CartesianGrid stroke="#e9efea" vertical={false} />
            <XAxis dataKey="day" tickLine={false} axisLine={false} tick={{ fill: '#64748b', fontSize: 10 }} />
            <YAxis allowDecimals={false} tickLine={false} axisLine={false} tick={{ fill: '#64748b', fontSize: 10 }} />
            <Tooltip
              contentStyle={{ border: '1px solid #e1ebe2', borderRadius: 10, fontSize: 12 }}
              formatter={(value) => [`${value} reports`, 'Submissions']}
            />
            <Line type="monotone" dataKey="reports" stroke="#16a34a" strokeWidth={2.5} dot={{ r: 3, fill: '#fff', stroke: '#15803d', strokeWidth: 2 }} />
          </LineChart>
        </ResponsiveContainer>
      </div>
    </Card>
  )
}

function CropCard({ rows }) {
  const cropData = useMemo(() => {
    if (rows.length === 0) return []
    const counts = new Map()
    for (const r of rows) {
      const c = r.crop || 'Unknown'
      counts.set(c, (counts.get(c) || 0) + 1)
    }
    return Array.from(counts.entries()).map(([name, count], idx) => ({
      name,
      value: Math.round((count / rows.length) * 100),
      count,
      color: CHART_PALETTE[idx % CHART_PALETTE.length],
    }))
  }, [rows])

  return (
    <Card className="officer-widget">
      <div className="officer-widget-header">
        <div><h2>Reports by Crop</h2><p>Share of live reports</p></div>
      </div>
      <div className="officer-crop-content">
        <div className="officer-donut">
          <ResponsiveContainer width="100%" height="100%">
            <PieChart>
              <Pie
                data={cropData.length ? cropData : [{ name: 'No reports', value: 100, color: '#e2e8f0' }]}
                dataKey="value"
                nameKey="name"
                innerRadius="63%"
                outerRadius="88%"
                paddingAngle={2}
                stroke="none"
              >
                {(cropData.length ? cropData : [{ name: 'No reports', value: 100, color: '#e2e8f0' }]).map((crop) => (
                  <Cell key={crop.name} fill={crop.color} />
                ))}
                <Label value={String(rows.length)} position="center" className="officer-donut-total" />
              </Pie>
              <Tooltip formatter={(value, name) => [`${value}%`, name]} />
            </PieChart>
          </ResponsiveContainer>
        </div>
        <ul className="officer-crop-legend">
          {cropData.length === 0 ? (
            <li><i style={{ backgroundColor: '#cbd5e1' }} /><span>No crop reports</span><strong>0%</strong></li>
          ) : (
            cropData.map((crop) => (
              <li key={crop.name}><i style={{ backgroundColor: crop.color }} /><span>{crop.name}</span><strong>{crop.value}%</strong></li>
            ))
          )}
        </ul>
      </div>
    </Card>
  )
}

function DiseasesCard({ rows }) {
  const topDiseases = useMemo(() => {
    if (rows.length === 0) return []
    const counts = new Map()
    for (const r of rows) {
      const d = r.disease || 'Unknown'
      counts.set(d, (counts.get(d) || 0) + 1)
    }
    return Array.from(counts.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 5)
      .map(([name, count], idx) => ({
        name,
        reports: String(count),
        percent: Math.round((count / rows.length) * 100),
        color: CHART_PALETTE[idx % CHART_PALETTE.length],
      }))
  }, [rows])

  return (
    <Card className="officer-widget officer-diseases-card">
      <div className="officer-widget-header">
        <div><h2>Top Diseases</h2><p>By live report volume</p></div>
        <Link className="officer-text-link" to="/officer/analytics" aria-label="View disease analytics"><ArrowUpRight size={17} /></Link>
      </div>
      {topDiseases.length === 0 ? (
        <p style={{ fontSize: 13, color: '#64748b', margin: '12px 0' }}>
          0 diseases detected yet.
        </p>
      ) : (
        <ul className="officer-disease-list">
          {topDiseases.map((disease) => (
            <li key={disease.name}>
              <div className="officer-disease-heading"><strong>{disease.name}</strong><span>{disease.reports}<small> ({disease.percent}%)</small></span></div>
              <div className="officer-progress-track"><span style={{ width: `${Math.min(100, disease.percent)}%`, backgroundColor: disease.color }} /></div>
            </li>
          ))}
        </ul>
      )}
    </Card>
  )
}

function OutbreaksCard({ rows }) {
  const flagged = useMemo(
    () => rows.filter((r) => r.flagged || String(r.disease).toLowerCase().includes('uncertain')),
    [rows],
  )

  return (
    <Card className="officer-widget officer-outbreak-card">
      <div className="officer-widget-header">
        <div className="officer-outbreak-title"><AlertTriangle size={17} /><div><h2>Flagged / Alerts <span>({flagged.length})</span></h2><p>Uncertain or disagreed cases</p></div></div>
        <Link className="officer-text-link" to="/officer/review-queue">Review queue <ArrowRight size={15} /></Link>
      </div>
      {flagged.length === 0 ? (
        <p style={{ fontSize: 13, color: '#64748b', margin: '12px 0' }}>
          0 active alerts or flagged anomalies.
        </p>
      ) : (
        <ul className="officer-outbreak-list">
          {flagged.slice(0, 4).map((item) => (
            <li key={item.id}>
              <span className="officer-risk-icon officer-risk-icon--warning"><AlertTriangle size={15} /></span>
              <span className="officer-outbreak-copy"><strong>{item.village}</strong><small>{item.disease} in {item.crop}</small></span>
              <span className="officer-risk-label officer-risk-label--warning">Review</span>
              <strong className="officer-outbreak-increase">{item.confidence}%</strong>
            </li>
          ))}
        </ul>
      )}
      <Link className="officer-outbreak-more" to="/officer/review-queue">Open Review Queue <ArrowRight size={14} /></Link>
    </Card>
  )
}

function resolveSyncedReportRow(report, talukaData = null) {
  if (report.server_report_id) {
    const classId = report.mobile_prediction?.class_id
    const canonicalDisease = getCanonicalDiseaseLabel(classId)
    const hasCoords =
      typeof report.latitude === 'number' &&
      typeof report.longitude === 'number'
    const match = hasCoords
      ? findTalukaForCoordinates(report.latitude, report.longitude, talukaData)
      : null
    return {
      id: report.client_report_id || report.server_report_id,
      village: hasCoords
        ? `${report.latitude.toFixed(4)}, ${report.longitude.toFixed(4)}`
        : (report.farmer_id || 'Field'),
      taluka: match?.taluka || (hasCoords ? 'GPS Verified' : '—'),
      district: match?.district || 'Maharashtra',
      crop: report.mobile_prediction?.crop || 'Unknown',
      disease: canonicalDisease ?? report.mobile_prediction?.disease ?? 'Unknown',
      confidence: Math.round(report.mobile_prediction?.confidence ?? 0),
      flagged: Boolean(report.hybrid_comparison?.disagreement_flagged || report.mobile_prediction?.is_uncertain),
      date: report.created_at,
    }
  }
  return report
}

function RecentReportsCard({ rows }) {
  return (
    <Card className="officer-widget officer-reports-card">
      <div className="officer-widget-header">
        <div className="officer-reports-title"><span><FileText size={17} /></span><div><h2>Recent Disease Reports</h2><p>Live submissions from the field ({rows.length})</p></div></div>
        <Link className="officer-text-link" to="/officer/reports">View all reports <ArrowRight size={15} /></Link>
      </div>
      {rows.length === 0 ? (
        <p style={{ fontSize: 13, color: '#64748b', padding: '16px 4px', margin: 0 }}>
          No crop reports uploaded yet. Capture and save a leaf image in the Farmer portal to see it here.
        </p>
      ) : (
        <div className="officer-table-scroll">
          <table className="officer-report-table">
            <thead>
              <tr><th>#</th><th>Report ID</th><th>GPS Coordinates</th><th>Taluka</th><th>District</th><th>Crop</th><th>Disease (Prediction)</th><th>Confidence</th><th>Date</th></tr>
            </thead>
            <tbody>
              {rows.map((report, index) => (
                <tr key={report.id}>
                  <td>{index + 1}</td>
                  <td><Link to={`/officer/reports?report=${report.id}`}>{report.id}</Link></td>
                  <td className="officer-report-village"><img src={leafPhoto} alt="" />{report.village}</td>
                  <td>{report.taluka}</td>
                  <td>{report.district}</td>
                  <td>{report.crop}</td>
                  <td><strong>{report.disease}</strong></td>
                  <td><span className="officer-confidence">{report.confidence}%</span></td>
                  <td>{report.date}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Card>
  )
}

function downloadReportCsv(rows) {
  const header = ['Report ID', 'Coordinates / Area', 'GPS Status', 'Region', 'Crop', 'Predicted disease', 'Confidence', 'Date']
  const csvRows = rows.map((report) => [
    report.id,
    report.village,
    report.taluka,
    report.district,
    report.crop,
    report.disease,
    `${report.confidence}%`,
    report.date,
  ])
  const csv = [header, ...csvRows].map((row) => row.map((cell) => `"${String(cell).replaceAll('"', '""')}"`).join(',')).join('\r\n')
  const downloadUrl = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }))
  const link = document.createElement('a')
  link.href = downloadUrl
  link.download = 'cropguard-live-reports.csv'
  document.body.append(link)
  link.click()
  link.remove()
  window.setTimeout(() => URL.revokeObjectURL(downloadUrl), 1000)
}

function QuickActionsCard({ rows }) {
  const navigate = useNavigate()
  return (
    <Card className="officer-widget officer-quick-actions">
      <div className="officer-widget-header"><div><h2>Quick Actions</h2><p>Common officer tasks</p></div></div>
      <div className="officer-action-grid">
        <button type="button" onClick={() => navigate('/officer/reports?mode=upload')}><Camera size={19} /><span>Upload Field Report</span></button>
        <button type="button" onClick={() => navigate('/officer/advisories?mode=create')}><Megaphone size={19} /><span>Send Advisory</span></button>
        <button type="button" onClick={() => navigate('/officer/review-queue?mode=add-expert')}><UserRoundPlus size={19} /><span>Add Expert Review</span></button>
        <button type="button" onClick={() => downloadReportCsv(rows)}><ArrowDownToLine size={19} /><span>Export Data</span></button>
      </div>
      <div className="officer-actions-note"><CheckCircle2 size={14} /> Live backend report feed active</div>
    </Card>
  )
}

const API_BASE =
  (typeof import.meta !== 'undefined' && import.meta.env?.VITE_API_BASE_URL) ||
  'http://127.0.0.1:8000/api/v1'

export default function OfficerDashboard({ syncedReports = undefined } = {}) {
  const [liveReports, setLiveReports] = useState([])
  const [talukaData, setTalukaData] = useState(null)
  const [mapLoadError, setMapLoadError] = useState('')

  useEffect(() => {
    const controller = new AbortController()
    fetch('/data/maharashtra-talukas.geojson', { signal: controller.signal })
      .then((response) => {
        if (!response.ok) {
          throw new Error(`Taluka boundary request failed with status ${response.status}.`)
        }
        return response.json()
      })
      .then((data) => {
        if (data.type !== 'FeatureCollection' || !Array.isArray(data.features)) {
          throw new TypeError('Taluka boundary data must be a FeatureCollection.')
        }
        setTalukaData(data)
      })
      .catch((error) => {
        if (error.name === 'AbortError') return
        console.error('Unable to load Maharashtra taluka boundary data.', error)
        setMapLoadError('Taluka boundaries could not be loaded. Please reload the dashboard to try again.')
      })
    return () => controller.abort()
  }, [])

  useEffect(() => {
    if (syncedReports !== undefined) return undefined
    let cancelled = false
    const loadReports = async () => {
      try {
        const tokenRes = await fetch(`${API_BASE}/auth/token`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ user_id: 'officer-dashboard-1', role: 'officer' }),
        })
        if (!tokenRes.ok) return
        const { access_token: token } = await tokenRes.json()
        const res = await fetch(`${API_BASE}/reports`, {
          headers: { Authorization: `Bearer ${token}` },
        })
        if (!res.ok) return
        const data = await res.json()
        if (!cancelled && Array.isArray(data)) {
          setLiveReports(data)
        }
      } catch {
        // Offline or backend unavailable: remain at 0.
      }
    }
    void loadReports()
    const timer = window.setInterval(() => {
      void loadReports()
    }, 10000)
    return () => {
      cancelled = true
      window.clearInterval(timer)
    }
  }, [syncedReports])

  const activeReportList = useMemo(
    () => syncedReports ?? liveReports,
    [liveReports, syncedReports],
  )
  const resolvedRows = useMemo(
    () => activeReportList.map((r) => resolveSyncedReportRow(r, talukaData)),
    [activeReportList, talukaData],
  )
  const gpsPinnedCount = useMemo(
    () =>
      activeReportList.filter(
        (r) => typeof r.latitude === 'number' && typeof r.longitude === 'number',
      ).length,
    [activeReportList],
  )
  const uniqueDiseaseCount = useMemo(() => {
    const set = new Set(
      resolvedRows
        .map((r) => r.disease)
        .filter((d) => d && !String(d).toLowerCase().includes('healthy')),
    )
    return set.size
  }, [resolvedRows])
  const flaggedCount = useMemo(
    () => resolvedRows.filter((r) => r.flagged).length,
    [resolvedRows],
  )

  const metrics = [
    { label: 'Total Reports', value: String(resolvedRows.length), icon: Leaf, tone: 'green', note: 'Live synced submissions', to: '/officer/reports' },
    { label: 'Diseases Detected', value: String(uniqueDiseaseCount), icon: Bug, tone: 'amber', note: 'Unique conditions', to: '/officer/analytics' },
    { label: 'GPS Pinned Locations', value: String(gpsPinnedCount), icon: MapPin, tone: 'green', note: 'Plotted on Maharashtra map', to: '/officer/surveillance-map' },
    { label: 'Districts Monitored', value: '35', icon: Layers, tone: 'mint', note: 'Maharashtra Census 2011', to: '/officer/master-data' },
    { label: 'Flagged / Uncertain', value: String(flaggedCount), icon: AlertTriangle, tone: 'red', note: 'Needs officer review', to: '/officer/review-queue' },
  ]

  return (
    <div className="officer-dashboard">
      <PageHeader
        eyebrow="Agriculture intelligence"
        title="Dashboard"
        description="Live Crop Disease Surveillance – Maharashtra."
        actions={<span className="officer-demo-chip"><i /> Live surveillance · Real data</span>}
      />

      <section className="officer-metrics-grid" aria-label="State-wide surveillance metrics">
        {metrics.map((metric) => <MetricCard key={metric.label} {...metric} />)}
      </section>

      <div className="officer-primary-grid">
        <Card className="officer-map-card">
          <div className="officer-widget-header officer-map-header">
            <div className="officer-map-title">
              <span className="officer-map-title-icon"><MapPin size={19} /></span>
              <div><h2>Maharashtra – Taluka Disease Map</h2><p>Taluka view · only affected talukas colored</p></div>
            </div>
            <Link className="officer-text-link" to="/officer/surveillance-map">Open map <ArrowRight size={15} /></Link>
          </div>
          <DistrictIntensityMap
            loadError={mapLoadError}
            reportList={activeReportList}
            talukaData={talukaData}
          />
        </Card>

        <div className="officer-insights-grid">
          <TrendCard rows={resolvedRows} />
          <CropCard rows={resolvedRows} />
          <DiseasesCard rows={resolvedRows} />
          <OutbreaksCard rows={resolvedRows} />
        </div>
      </div>

      <div className="officer-lower-grid">
        <RecentReportsCard rows={resolvedRows} />
        <QuickActionsCard rows={resolvedRows} />
      </div>

      <footer className="officer-dashboard-footer">
        <span><Leaf size={14} /> CropGuard Agriculture Intelligence</span>
        <span>Live surveillance data · Synced from farmer reports</span>
      </footer>
    </div>
  )
}
