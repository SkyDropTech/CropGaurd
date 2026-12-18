import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest'
import ReviewQueuePage from './ReviewQueuePage.jsx'

const mockCase = {
  case_id: 'CASE-9988AABB',
  submitted_by: 'farmer-device-1',
  crop_id: 'Tomato',
  crop_variety: 'Abhinav',
  growth_stage: 'Flowering',
  district: 'Pune',
  taluka: 'Baramati',
  village: 'Malegaon',
  coordinates: { lat: 18.151, lng: 74.577, consented: true },
  anomaly_reason: 'uncertain_or_unknown_disease',
  investigation_status: 'Awaiting Officer Review',
  priority: 'high',
  verification_status: 'pending_expert_review',
  ai_analysis: {
    mobile_class_id: 'unknown',
    mobile_crop: 'Tomato',
    mobile_disease: 'Uncertain',
    mobile_confidence: 42.5,
    is_uncertain: true,
    model_version: 'mobilenet_v3_small',
  },
  symptoms: ['Yellowing along leaf margins'],
  affected_plants_count: 'Around 15 plants',
  field_spread: 'One section',
  symptom_timeline: 'Started 4 days ago',
  environmental_conditions: { recent_rainfall: 'Light rain 2 days ago' },
  treatment_history: { tried_treatment: 'No treatment yet' },
  conversation_history: [
    { role: 'assistant', text: 'What changes have you observed?', timestamp: '2026-12-18T10:00:00Z' },
    { role: 'farmer', text: 'Yellowing along leaf margins', timestamp: '2026-12-18T10:01:00Z' },
  ],
  ai_summary: 'Crop: Tomato. Reported symptoms: Yellowing along leaf margins.',
  additional_images: [],
  created_at: '2026-12-18T10:00:00Z',
}

describe('ReviewQueuePage', () => {
  const originalFetch = globalThis.fetch

  beforeEach(() => {
    globalThis.fetch = vi.fn(async (url, init) => {
      const urlStr = String(url)
      if (urlStr.includes('/auth/token')) {
        return new Response(JSON.stringify({ access_token: 'mock-expert-jwt' }), { status: 200 })
      }
      if (urlStr.endsWith('/field-cases') && (!init || !init.method || init.method === 'GET')) {
        return new Response(JSON.stringify([mockCase]), { status: 200 })
      }
      if (urlStr.includes('/field-cases/CASE-9988AABB/verify')) {
        return new Response(
          JSON.stringify({
            ...mockCase,
            verification_status: 'expert_verified',
            investigation_status: 'Verified',
            verified_crop: 'Tomato',
            verified_disease: 'Potassium Deficiency',
            verified_by: 'expert-officer-1',
            verified_at: '2026-12-18T11:00:00Z',
          }),
          { status: 200 },
        )
      }
      return new Response(JSON.stringify({}), { status: 200 })
    })
  })

  afterEach(() => {
    globalThis.fetch = originalFetch
  })

  it('lists anomaly cases, opens detailed 9-section view, and saves human verification', async () => {
    render(<ReviewQueuePage />)

    await waitFor(() => {
      expect(screen.getByText('CASE-9988AABB')).toBeInTheDocument()
    })
    expect(screen.getByText(/Priority: HIGH/i)).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: /Open Investigation/i }))

    await waitFor(() => {
      expect(screen.getByText('1. Case Overview')).toBeInTheDocument()
    })
    expect(screen.getByText('2. Original AI Analysis')).toBeInTheDocument()
    expect(screen.getByText('7. Chatbot Investigation Summary')).toBeInTheDocument()
    expect(screen.getByText('AI-Generated Summary')).toBeInTheDocument()
    expect(screen.getByText('9. Human Verification (Saved Separately from AI Prediction)')).toBeInTheDocument()

    const diseaseInput = screen.getByPlaceholderText(/Magnesium Deficiency/i)
    fireEvent.change(diseaseInput, { target: { value: 'Potassium Deficiency' } })
    fireEvent.click(screen.getByRole('button', { name: /Save Human Verification/i }))

    await waitFor(() => {
      expect(screen.getByText(/Last verified by expert-officer-1/i)).toBeInTheDocument()
    })
  })
})
