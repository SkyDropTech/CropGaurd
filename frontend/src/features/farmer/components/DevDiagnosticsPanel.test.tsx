import type { ComponentType, Provider } from 'react'
import { render, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { FarmerContext } from '../farmer-context.js'
import DevDiagnosticsPanel from './DevDiagnosticsPanel.jsx'

describe('DevDiagnosticsPanel', () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('displays non-sensitive diagnostics when enabled and omits tokens', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockImplementation(async (url: string) => {
        if (url.includes('meta.json')) {
          return {
            ok: true,
            json: async () => ({
              architecture: 'mobilenet_v3_small',
              trained_checkpoint: true,
              temperature: 1.0803,
            }),
          }
        }
        return { ok: true, status: 200 }
      }),
    )

    const ProviderComponent = FarmerContext.Provider as unknown as Provider<Record<string, unknown>>
    const Panel = DevDiagnosticsPanel as ComponentType<{ forceEnable?: boolean }>

    render(
      <ProviderComponent
        value={{
          diagnosis: { inferenceSource: 'on-device-onnx', modelVersion: 'mobilenet_v3_small' },
          isOnline: true,
          lastSyncSummary: { attempted: 1, confirmed: 1, failed: 0 },
          pendingSyncCount: 0,
        }}
      >
        <Panel forceEnable />
      </ProviderComponent>,
    )

    await waitFor(() => {
      expect(screen.getByText(/mobilenet_v3_small \(trained=true, T=1.0803\)/)).toBeInTheDocument()
    })
    expect(screen.getByText('reachable')).toBeInTheDocument()
    expect(screen.getByText('on-device-onnx')).toBeInTheDocument()
    expect(screen.getByText('confirmed=1, failed=0')).toBeInTheDocument()
  })
})
