import { useCallback, useEffect, useRef, useState } from 'react'
import {
  AlertTriangle,
  ArrowDownToLine,
  ArrowRight,
  ArrowUpRight,
  Bug,
  Camera,
  CheckCircle2,
  CircleHelp,
  FileText,
  House,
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
import leafPhoto from '../../../assets/sample-tomato-leaf.png'

const trendData = [
  { day: '10 Dec', reports: 482 },
  { day: '11 Dec', reports: 690 },
  { day: '12 Dec', reports: 824 },
  { day: '13 Dec', reports: 1190 },
  { day: '14 Dec', reports: 1562 },
  { day: '15 Dec', reports: 1854 },
  { day: '16 Dec', reports: 2180 },
]

const cropData = [
  { name: 'Soybean', value: 28, color: '#16a34a' },
  { name: 'Tomato', value: 18, color: '#f5c542' },
  { name: 'Cotton', value: 16, color: '#3b9df5' },
  { name: 'Onion', value: 12, color: '#8b5cf6' },
  { name: 'Chilli', value: 8, color: '#a3d977' },
  { name: 'Others', value: 18, color: '#b8c2c9' },
]

const topDiseases = [
  { name: 'Early Blight', reports: '3,210', percent: 25, color: '#ef4444' },
  { name: 'Leaf Spot', reports: '2,441', percent: 19, color: '#f97316' },
  { name: 'Powdery Mildew', reports: '1,892', percent: 14.7, color: '#facc15' },
  { name: 'Rust', reports: '1,256', percent: 9.8, color: '#84cc16' },
  { name: 'Others', reports: '4,043', percent: 31.5, color: '#94a3b8' },
]

const outbreaks = [
  { area: 'Pune – Baramati', disease: 'Early Blight in Tomato', risk: 'Critical', increase: '+185%', tone: 'danger' },
  { area: 'Solapur – Madha', disease: 'Leaf Spot in Soybean', risk: 'High', increase: '+96%', tone: 'warning' },
  { area: 'Nashik – Niphad', disease: 'Downy Mildew in Onion', risk: 'High', increase: '+82%', tone: 'warning' },
]

const reports = [
  { id: 'CG-48291', village: 'Khandala', taluka: 'Bhor', district: 'Pune', crop: 'Tomato', disease: 'Early Blight', confidence: 94, date: '16 Dec, 10:24' },
  { id: 'CG-48290', village: 'Nirawade', taluka: 'Baramati', district: 'Pune', crop: 'Soybean', disease: 'Leaf Spot', confidence: 88, date: '16 Dec, 09:47' },
  { id: 'CG-48289', village: 'Wadgaon', taluka: 'Niphad', district: 'Nashik', crop: 'Onion', disease: 'Downy Mildew', confidence: 92, date: '15 Dec, 18:32' },
]

const hotspotScores = {
  Ahmadnagar: 68,
  Aurangabad: 54,
  Nashik: 73,
  Pune: 92,
  Solapur: 66,
  Thane: 61,
  Wardha: 58,
  Yavatmal: 47,
}

function getIntensity(district) {
  if (hotspotScores[district]) return hotspotScores[district]
  const hash = [...district].reduce((value, character) => value + character.charCodeAt(0), 0)
  return 9 + (hash % 36)
}

function getIntensityColor(score) {
  if (score >= 80) return '#dc2626'
  if (score >= 60) return '#f97316'
  if (score >= 40) return '#facc15'
  return '#4caf50'
}

function getIntensityLabel(score) {
  if (score >= 80) return 'Critical'
  if (score >= 60) return 'High'
  if (score >= 40) return 'Medium'
  return 'Low'
}

function MapBounds({ layerRef, selectedDistrict }) {
  const map = useMap()

  useEffect(() => {
    const geoJsonLayer = layerRef.current
    if (!geoJsonLayer) return

    let selectedLayer
    geoJsonLayer.eachLayer((layer) => {
      if (layer.feature?.properties?.district === selectedDistrict) selectedLayer = layer
    })

    const bounds = selectedLayer?.getBounds() ?? geoJsonLayer.getBounds()
    if (bounds.isValid()) {
      map.fitBounds(bounds, { padding: [12, 12], maxZoom: selectedDistrict ? 8 : 6 })
    }
  }, [layerRef, map, selectedDistrict])

  return null
}

function DistrictIntensityMap({ reportList = [] }) {
  const [selectedDistrict, setSelectedDistrict] = useState('')
  const [districtData, setDistrictData] = useState(null)
  const [loadError, setLoadError] = useState('')
  const layerRef = useRef(null)
  const districts = districtData?.features ?? []

  useEffect(() => {
    const controller = new AbortController()
    fetch('/data/maharashtra-districts.geojson', { signal: controller.signal })
      .then((response) => {
        if (!response.ok) {
          throw new Error(`District boundary request failed with status ${response.status}.`)
        }
        return response.json()
      })
      .then((data) => {
        if (data.type !== 'FeatureCollection' || !Array.isArray(data.features) || data.features.length !== 35) {
          throw new TypeError('District boundary data must contain the 35 Census 2011 Maharashtra districts.')
        }
        setDistrictData(data)
      })
      .catch((error) => {
        if (error.name === 'AbortError') return
        console.error('Unable to load Maharashtra district boundary data.', error)
        setLoadError('District boundaries could not be loaded. Please reload the dashboard to try again.')
      })

    return () => controller.abort()
  }, [])

  const selectedFeature = districts.find(
    (feature) => feature.properties.district === selectedDistrict,
  )
  const selectedScore = selectedDistrict ? getIntensity(selectedDistrict) : null

  const styleDistrict = useCallback((feature) => {
    const name = feature.properties.district
    const selected = name === selectedDistrict
    return {
      color: selected ? '#064e3b' : '#ffffff',
      fillColor: getIntensityColor(getIntensity(name)),
      fillOpacity: selected ? 0.9 : 0.72,
      opacity: 1,
      weight: selected ? 2.5 : 1,
    }
  }, [selectedDistrict])

  const handleEachDistrict = useCallback((feature, layer) => {
    const name = feature.properties.district
    const score = getIntensity(name)
    layer.bindTooltip(`${name}: demo intensity score ${score}`, { sticky: true })
    layer.on('click', () => setSelectedDistrict(name))
  }, [])

  if (loadError) return <div className="officer-map-message officer-map-message--error" role="alert">{loadError}</div>
  if (!districtData) return <div className="officer-map-message" role="status">Loading 2011 district boundaries…</div>

  return (
    <div className="officer-map-layout">
      <div className="officer-map-visual">
        <MapContainer
          center={[19.4, 75.6]}
          zoom={6}
          minZoom={5}
          maxZoom={9}
          zoomControl={false}
          scrollWheelZoom={false}
          className="officer-leaflet-map"
        >
          <GeoJSON
            key={selectedDistrict}
            ref={layerRef}
            data={districtData}
            style={styleDistrict}
            onEachFeature={handleEachDistrict}
          />
          {reportList
            .filter(
              (r) =>
                typeof r.latitude === 'number' &&
                typeof r.longitude === 'number',
            )
            .map((r) => {
              const row = resolveSyncedReportRow(r)
              return (
                <CircleMarker
                  key={row.id}
                  center={[r.latitude, r.longitude]}
                  radius={7}
                  pathOptions={{
                    color: '#991b1b',
                    fillColor: '#ef4444',
                    fillOpacity: 0.85,
                    weight: 2,
                  }}
                >
                  <Popup>
                    <strong>{row.crop} — {row.disease}</strong>
                    <br />
                    Confidence: {row.confidence}%
                    <br />
                    GPS: {r.latitude.toFixed(4)}, {r.longitude.toFixed(4)}
                  </Popup>
                </CircleMarker>
              )
            })}
          <MapBounds layerRef={layerRef} selectedDistrict={selectedDistrict} />
          <ZoomControl position="bottomleft" />
          <ScaleControl position="bottomleft" imperial={false} />
        </MapContainer>
        <div className="officer-map-legend" aria-label="Disease intensity legend">
          <strong>DEMO INTENSITY</strong>
          <span><i className="intensity-dot intensity-dot--critical" />Critical ≥80</span>
          <span><i className="intensity-dot intensity-dot--high" />High 60–79</span>
          <span><i className="intensity-dot intensity-dot--medium" />Medium 40–59</span>
          <span><i className="intensity-dot intensity-dot--low" />Low &lt;40</span>
        </div>
      </div>
      <div className="officer-map-footer">
        <div className="officer-map-selection" aria-live="polite">
          {selectedFeature ? (
            <>
              <span className="officer-map-selection-icon"><MapPin size={16} /></span>
              <span><strong>{selectedDistrict}</strong><small>Demo intensity score {selectedScore} · {getIntensityLabel(selectedScore)} risk</small></span>
            </>
          ) : (
            <span className="officer-map-hint">Select a district on the map or from the list.</span>
          )}
        </div>
        <label className="officer-map-select">
          <span className="visually-hidden">Select a district</span>
          <select value={selectedDistrict} onChange={(event) => setSelectedDistrict(event.target.value)}>
            <option value="">Select district</option>
            {districts.map((feature) => (
              <option key={feature.properties.censusDistrictCode} value={feature.properties.district}>
                {feature.properties.district}
              </option>
            ))}
          </select>
        </label>
      </div>
      <p className="officer-map-source">
        2011 district boundaries (35 districts) · Intensity is illustrative demo data. Boundary source:{' '}
        <a href="https://github.com/datameet/maps/tree/master/Districts/Census_2011" target="_blank" rel="noreferrer">
          DataMeet / Census of India
        </a>{' '}
        · <a href="https://creativecommons.org/licenses/by/2.5/in/" target="_blank" rel="noreferrer">CC BY 2.5 India</a>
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

function TrendCard() {
  return (
    <Card className="officer-widget">
      <div className="officer-widget-header">
        <div><h2>Report Trend</h2><p>Daily submissions · this week</p></div>
        <Badge tone="success"><TrendingUp size={13} /> +24%</Badge>
      </div>
      <div className="officer-chart officer-chart--trend">
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={trendData} margin={{ top: 12, right: 8, left: -18, bottom: 0 }}>
            <CartesianGrid stroke="#e9efea" vertical={false} />
            <XAxis dataKey="day" tickLine={false} axisLine={false} tick={{ fill: '#64748b', fontSize: 10 }} />
            <YAxis tickLine={false} axisLine={false} tick={{ fill: '#64748b', fontSize: 10 }} />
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

function CropCard() {
  return (
    <Card className="officer-widget">
      <div className="officer-widget-header">
        <div><h2>Reports by Crop</h2><p>Share of all reports</p></div>
      </div>
      <div className="officer-crop-content">
        <div className="officer-donut">
          <ResponsiveContainer width="100%" height="100%">
            <PieChart>
              <Pie data={cropData} dataKey="value" nameKey="name" innerRadius="63%" outerRadius="88%" paddingAngle={2} stroke="none">
                {cropData.map((crop) => <Cell key={crop.name} fill={crop.color} />)}
                <Label value="12,842" position="center" className="officer-donut-total" />
              </Pie>
              <Tooltip formatter={(value, name) => [`${value}%`, name]} />
            </PieChart>
          </ResponsiveContainer>
        </div>
        <ul className="officer-crop-legend">
          {cropData.map((crop) => (
            <li key={crop.name}><i style={{ backgroundColor: crop.color }} /><span>{crop.name}</span><strong>{crop.value}%</strong></li>
          ))}
        </ul>
      </div>
    </Card>
  )
}

function DiseasesCard() {
  return (
    <Card className="officer-widget officer-diseases-card">
      <div className="officer-widget-header">
        <div><h2>Top Diseases</h2><p>This week · by report volume</p></div>
        <Link className="officer-text-link" to="/officer/analytics" aria-label="View disease analytics"><ArrowUpRight size={17} /></Link>
      </div>
      <ul className="officer-disease-list">
        {topDiseases.map((disease) => (
          <li key={disease.name}>
            <div className="officer-disease-heading"><strong>{disease.name}</strong><span>{disease.reports}<small> ({disease.percent}%)</small></span></div>
            <div className="officer-progress-track"><span style={{ width: `${disease.percent * 2.3}%`, backgroundColor: disease.color }} /></div>
          </li>
        ))}
      </ul>
    </Card>
  )
}

function OutbreaksCard() {
  return (
    <Card className="officer-widget officer-outbreak-card">
      <div className="officer-widget-header">
        <div className="officer-outbreak-title"><AlertTriangle size={17} /><div><h2>Active Outbreaks <span>(6)</span></h2><p>Requiring attention</p></div></div>
        <Link className="officer-text-link" to="/officer/outbreak-alerts">View all <ArrowRight size={15} /></Link>
      </div>
      <ul className="officer-outbreak-list">
        {outbreaks.map((outbreak) => (
          <li key={outbreak.area}>
            <span className={`officer-risk-icon officer-risk-icon--${outbreak.tone}`}><AlertTriangle size={15} /></span>
            <span className="officer-outbreak-copy"><strong>{outbreak.area}</strong><small>{outbreak.disease}</small></span>
            <span className={`officer-risk-label officer-risk-label--${outbreak.tone}`}>{outbreak.risk}</span>
            <strong className="officer-outbreak-increase">{outbreak.increase}</strong>
          </li>
        ))}
      </ul>
      <Link className="officer-outbreak-more" to="/officer/outbreak-alerts">Open outbreak monitoring <ArrowRight size={14} /></Link>
    </Card>
  )
}

function resolveSyncedReportRow(report) {
  if (report.server_report_id) {
    const classId = report.mobile_prediction?.class_id
    const canonicalDisease = getCanonicalDiseaseLabel(classId)
    const hasCoords =
      typeof report.latitude === 'number' &&
      typeof report.longitude === 'number'
    return {
      id: report.client_report_id || report.server_report_id,
      village: hasCoords
        ? `${report.latitude.toFixed(4)}, ${report.longitude.toFixed(4)}`
        : (report.farmer_id || 'Field'),
      taluka: hasCoords ? 'GPS Verified' : '—',
      district: 'Maharashtra',
      crop: report.mobile_prediction?.crop || 'Unknown',
      disease: canonicalDisease ?? report.mobile_prediction?.disease ?? 'Unknown',
      confidence: Math.round(report.mobile_prediction?.confidence ?? 0),
      date: report.created_at,
    }
  }
  return report
}

function RecentReportsCard({ reportList = reports }) {
  const rows = reportList.map(resolveSyncedReportRow)
  return (
    <Card className="officer-widget officer-reports-card">
      <div className="officer-widget-header">
        <div className="officer-reports-title"><span><FileText size={17} /></span><div><h2>Recent Disease Reports</h2><p>Latest submissions from the field</p></div></div>
        <Link className="officer-text-link" to="/officer/reports">View all reports <ArrowRight size={15} /></Link>
      </div>
      <div className="officer-table-scroll">
        <table className="officer-report-table">
          <thead>
            <tr><th>#</th><th>Report ID</th><th>Village</th><th>Taluka</th><th>District</th><th>Crop</th><th>Disease (Prediction)</th><th>Confidence</th><th>Date</th></tr>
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
      <div className="officer-report-footnote"><CircleHelp size={13} /> Sample report records for dashboard preview</div>
    </Card>
  )
}

function downloadReportCsv() {
  const header = ['Report ID', 'Village', 'Taluka', 'District', 'Crop', 'Predicted disease', 'Confidence', 'Date']
  const rows = reports.map((report) => [
    report.id,
    report.village,
    report.taluka,
    report.district,
    report.crop,
    report.disease,
    `${report.confidence}%`,
    report.date,
  ])
  const csv = [header, ...rows].map((row) => row.map((cell) => `"${String(cell).replaceAll('"', '""')}"`).join(',')).join('\r\n')
  const downloadUrl = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }))
  const link = document.createElement('a')
  link.href = downloadUrl
  link.download = 'cropguard-recent-reports-demo.csv'
  document.body.append(link)
  link.click()
  link.remove()
  window.setTimeout(() => URL.revokeObjectURL(downloadUrl), 1000)
}

function QuickActionsCard() {
  const navigate = useNavigate()
  return (
    <Card className="officer-widget officer-quick-actions">
      <div className="officer-widget-header"><div><h2>Quick Actions</h2><p>Common officer tasks</p></div></div>
      <div className="officer-action-grid">
        <button type="button" onClick={() => navigate('/officer/reports?mode=upload')}><Camera size={19} /><span>Upload Field Report</span></button>
        <button type="button" onClick={() => navigate('/officer/advisories?mode=create')}><Megaphone size={19} /><span>Send Advisory</span></button>
        <button type="button" onClick={() => navigate('/officer/review-queue?mode=add-expert')}><UserRoundPlus size={19} /><span>Add Expert Review</span></button>
        <button type="button" onClick={downloadReportCsv}><ArrowDownToLine size={19} /><span>Export Data</span></button>
      </div>
      <div className="officer-actions-note"><CheckCircle2 size={14} /> Data shown is for demonstration</div>
    </Card>
  )
}

const API_BASE =
  (typeof import.meta !== 'undefined' && import.meta.env?.VITE_API_BASE_URL) ||
  'http://127.0.0.1:8000/api/v1'

export default function OfficerDashboard({ syncedReports = undefined } = {}) {
  const [liveReports, setLiveReports] = useState(null)

  useEffect(() => {
    if (syncedReports !== undefined) return undefined
    let cancelled = false
    ;(async () => {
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
        if (!cancelled && Array.isArray(data) && data.length > 0) {
          setLiveReports(data)
        }
      } catch {
        // Offline or backend unavailable: preserve demo preview.
      }
    })()
    return () => {
      cancelled = true
    }
  }, [syncedReports])

  const activeReportList = syncedReports ?? liveReports ?? reports
  const metrics = [
    { label: 'Total Reports', value: '12,842', icon: Leaf, tone: 'green', note: '+24% vs last week', to: '/officer/reports' },
    { label: 'Diseases Detected', value: '26', icon: Bug, tone: 'amber', note: 'Across monitored crops', to: '/officer/analytics' },
    { label: 'Districts Monitored', value: '35', icon: MapPin, tone: 'green', note: '2011 Census boundaries', to: '/officer/surveillance-map' },
    { label: 'Talukas', value: '358', icon: Layers, tone: 'mint', note: 'Across Maharashtra', to: '/officer/master-data' },
    { label: 'Villages', value: '8,412', icon: House, tone: 'green', note: 'Reporting locations', to: '/officer/master-data' },
    { label: 'Active Outbreaks', value: '6', icon: AlertTriangle, tone: 'red', note: '3 need attention', to: '/officer/outbreak-alerts' },
  ]

  return (
    <div className="officer-dashboard">
      <PageHeader
        eyebrow="Agriculture intelligence"
        title="Dashboard"
        description="State-wide Crop Disease Surveillance – Maharashtra."
        actions={<span className="officer-demo-chip"><i /> Live overview · Demo data</span>}
      />

      <section className="officer-metrics-grid" aria-label="State-wide surveillance metrics">
        {metrics.map((metric) => <MetricCard key={metric.label} {...metric} />)}
      </section>

      <div className="officer-primary-grid">
        <Card className="officer-map-card">
          <div className="officer-widget-header officer-map-header">
            <div className="officer-map-title">
              <span className="officer-map-title-icon"><MapPin size={19} /></span>
              <div><h2>Maharashtra – Disease Intensity</h2><p>District view · sample intensity scores</p></div>
            </div>
            <Link className="officer-text-link" to="/officer/surveillance-map">Open map <ArrowRight size={15} /></Link>
          </div>
          <DistrictIntensityMap reportList={activeReportList} />
        </Card>

        <div className="officer-insights-grid">
          <TrendCard />
          <CropCard />
          <DiseasesCard />
          <OutbreaksCard />
        </div>
      </div>

      <div className="officer-lower-grid">
        <RecentReportsCard reportList={activeReportList} />
        <QuickActionsCard />
      </div>

      <footer className="officer-dashboard-footer">
        <span><Leaf size={14} /> CropGuard Agriculture Intelligence</span>
        <span>Mock surveillance figures · Updated 16 Dec 2026</span>
      </footer>
    </div>
  )
}
