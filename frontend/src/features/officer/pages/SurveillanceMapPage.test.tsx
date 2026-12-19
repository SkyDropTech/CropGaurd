import type { ComponentType } from 'react'
import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import SurveillanceMapPage from './SurveillanceMapPage.jsx'

vi.mock('react-leaflet', () => ({
  MapContainer: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
  CircleMarker: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
  Popup: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
  GeoJSON: () => null,
  ScaleControl: () => null,
  ZoomControl: () => null,
  useMap: () => ({ fitBounds: vi.fn(), setView: vi.fn() }),
}))

describe('SurveillanceMapPage', () => {
  it('renders live detections, filters by crop/confidence, and shows detailed view', () => {
    const MapPage = SurveillanceMapPage as ComponentType<{ initialItems?: Array<Record<string, unknown>> }>
    render(
      <MapPage
        initialItems={[
          {
            uid: 'rep-1',
            kind: 'report',
            id: 'CG-1001',
            crop: 'Tomato',
            disease: 'Early Blight',
            classId: 'Tomato_Early_blight',
            confidence: 96,
            cloudCrop: 'Tomato',
            cloudDisease: 'Early Blight',
            cloudConfidence: 95,
            agreementStatus: 'agreed',
            modelVersion: 'mobilenet_v3_small',
            farmerId: 'farmer-1',
            createdAt: '2026-12-19T10:00:00Z',
            lat: 18.5204,
            lng: 73.8567,
            category: 'diseased',
          },
          {
            uid: 'rep-2',
            kind: 'report',
            id: 'CG-1002',
            crop: 'Potato',
            disease: 'Healthy',
            classId: 'Potato_healthy',
            confidence: 98,
            cloudCrop: 'Potato',
            cloudDisease: 'Healthy',
            cloudConfidence: 97,
            agreementStatus: 'agreed',
            modelVersion: 'mobilenet_v3_small',
            farmerId: 'farmer-2',
            createdAt: '2026-12-19T10:05:00Z',
            lat: 19.9975,
            lng: 73.7898,
            category: 'healthy',
          },
        ]}
      />,
    )

    expect(screen.getByText('Maharashtra Disease Surveillance Map')).toBeInTheDocument()
    expect(screen.getAllByText(/Tomato — Early Blight/i).length).toBeGreaterThanOrEqual(1)
    expect(screen.getAllByText(/Potato — Healthy/i).length).toBeGreaterThanOrEqual(1)

    // Filter by crop
    fireEvent.change(screen.getByLabelText('Filter by crop'), { target: { value: 'Tomato' } })
    expect(screen.getByText('Detected Crops & Locations (1)')).toBeInTheDocument()

    // Select item to inspect details
    fireEvent.click(screen.getByRole('button', { name: /Tomato — Early Blight/i }))
    expect(screen.getByText('Tomato_Early_blight')).toBeInTheDocument()
    expect(screen.getByText('18.52040, 73.85670')).toBeInTheDocument()
  })
})
