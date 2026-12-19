import type { ComponentType } from 'react'
import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import OfficerDashboard from './OfficerDashboard.jsx'

vi.mock('react-leaflet', () => ({
  MapContainer: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
  CircleMarker: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
  Popup: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
  GeoJSON: () => null,
  ScaleControl: () => null,
  ZoomControl: () => null,
  useMap: () => ({ fitBounds: vi.fn() }),
}))

vi.mock('recharts', () => ({
  ResponsiveContainer: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
  LineChart: () => null,
  Line: () => null,
  CartesianGrid: () => null,
  XAxis: () => null,
  YAxis: () => null,
  Tooltip: () => null,
  PieChart: () => null,
  Pie: () => null,
  Cell: () => null,
  Label: () => null,
}))

describe('OfficerDashboard synced report labels', () => {
  beforeEach(() => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({ ok: false, status: 404, json: async () => ({}) }),
    )
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('renders synced reports with canonical disease labels from class_id', () => {
    const Dashboard = OfficerDashboard as ComponentType<{ syncedReports?: Array<Record<string, unknown>> }>
    render(
      <MemoryRouter>
        <Dashboard
          syncedReports={[
            {
              server_report_id: 'SRV-001',
              client_report_id: 'CG-900001',
              farmer_id: 'farmer-1',
              created_at: '18 Dec, 11:00',
              mobile_prediction: {
                class_id: 'Potato_Late_blight',
                crop: 'Potato',
                disease: 'ignored-label',
                confidence: 89,
              },
            },
          ]}
        />
      </MemoryRouter>,
    )

    expect(screen.getByText('CG-900001')).toBeInTheDocument()
    expect(screen.getAllByText('Potato').length).toBeGreaterThanOrEqual(1)
    expect(screen.getAllByText('Late Blight').length).toBeGreaterThanOrEqual(1)
    expect(screen.queryByText('ignored-label')).not.toBeInTheDocument()
  })

  it('starts at zero with no fake reports when syncedReports is empty', () => {
    const Dashboard = OfficerDashboard as ComponentType<{ syncedReports?: Array<Record<string, unknown>> }>
    render(
      <MemoryRouter>
        <Dashboard syncedReports={[]} />
      </MemoryRouter>,
    )

    expect(screen.getByText(/No crop reports uploaded yet/i)).toBeInTheDocument()
    expect(screen.getByText(/0 diseases detected yet/i)).toBeInTheDocument()
    expect(screen.getByText(/0 active alerts or flagged anomalies/i)).toBeInTheDocument()
    expect(screen.queryByText('12,842')).not.toBeInTheDocument()
  })
})
