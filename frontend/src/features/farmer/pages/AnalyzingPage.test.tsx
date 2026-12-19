import type { Provider } from 'react'
import { render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'
import AnalyzingPage from './AnalyzingPage.jsx'
import ResultPage from './ResultPage.jsx'
import { FarmerContext } from '../farmer-context.js'
import * as classifier from '../../../ml/onDeviceClassifier.ts'

describe('AnalyzingPage -> ResultPage on-device inference flow', () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('runs on-device classification and displays uncertain warning when model is uncertain', async () => {
    const setDiagnosis = vi.fn()
    const uncertainDiagnosis = {
      classId: 'unknown',
      cropId: 'unknown',
      cropEn: 'Uncertain crop',
      cropMr: 'अनिश्चित पीक',
      diseaseEn: 'Uncertain / Unknown condition',
      diseaseMr: 'अनिश्चित / अज्ञात स्थिती',
      healthy: false,
      confidence: 32,
      top1Prob: 0.32,
      margin: 0.04,
      entropy: 0.91,
      isUncertain: true,
      uncertaintyReasons: ['low-confidence', 'low-margin', 'high-entropy'],
      topClass: {
        index: 6,
        id: 'Tomato_Early_blight',
        cropEn: 'Tomato',
        cropMr: 'टोमॅटो',
        diseaseEn: 'Early Blight',
        diseaseMr: 'अर्ली ब्लाइट',
        healthy: false,
      },
      modelVersion: 'mobilenet_v3_small',
      trainedCheckpoint: false,
      inferenceSource: 'on-device-onnx' as const,
    }

    vi.spyOn(classifier, 'classifyCropPhoto').mockResolvedValue(uncertainDiagnosis)

    const ProviderComponent = FarmerContext.Provider as unknown as Provider<Record<string, unknown>>

    render(
      <ProviderComponent
        value={{
          diagnosis: uncertainDiagnosis,
          isOnline: false,
          language: 'en',
          photo: {
            name: 'leaf.jpg',
            src: 'data:image/jpeg;base64,ZmFrZQ==',
            coordinates: { lat: 18.5204, lng: 73.8567 },
          },
          setDiagnosis,
          submitReport: vi.fn(),
        }}
      >
        <MemoryRouter initialEntries={['/farmer/analyzing']}>
          <Routes>
            <Route element={<AnalyzingPage />} path="/farmer/analyzing" />
            <Route element={<ResultPage />} path="/farmer/result" />
          </Routes>
        </MemoryRouter>
      </ProviderComponent>,
    )

    await waitFor(() => {
      expect(screen.getByText('On-device scan result')).toBeInTheDocument()
    })

    expect(setDiagnosis).toHaveBeenCalledWith(
      expect.objectContaining({
        classId: 'unknown',
        isUncertain: true,
        confidence: 32,
      }),
    )
    expect(screen.getByText('Uncertain / Unknown condition', { selector: 'strong' })).toBeInTheDocument()
    expect(screen.getByText(/not yet trained on PlantVillage/i)).toBeInTheDocument()
  })

  it('redirects farmer back to capture when location coordinates are missing on ResultPage', () => {
    const ProviderComponent = FarmerContext.Provider as unknown as Provider<Record<string, unknown>>
    render(
      <ProviderComponent
        value={{
          diagnosis: {
            classId: 'Tomato_Early_blight',
            cropEn: 'Tomato',
            diseaseEn: 'Early Blight',
            confidence: 95,
            isUncertain: false,
          },
          isOnline: true,
          language: 'en',
          photo: { name: 'leaf.jpg', src: 'data:image/jpeg;base64,ZmFrZQ==' },
          setDiagnosis: vi.fn(),
          submitReport: vi.fn(),
        }}
      >
        <MemoryRouter initialEntries={['/farmer/result']}>
          <Routes>
            <Route element={<div>Capture Redirect Target</div>} path="/farmer/capture" />
            <Route element={<ResultPage />} path="/farmer/result" />
          </Routes>
        </MemoryRouter>
      </ProviderComponent>,
    )

    expect(screen.getByText('Capture Redirect Target')).toBeInTheDocument()
  })
})
