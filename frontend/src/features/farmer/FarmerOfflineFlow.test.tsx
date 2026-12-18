import { act, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import FarmerLayout from './FarmerLayout.jsx'
import { closeAndResetDb, DB_NAME } from '../../services/storage/db.ts'
import { saveReportOffline } from '../../services/storage/reportRepository.ts'

describe('FarmerLayout offline status & pending sync indicator', () => {
  beforeEach(async () => {
    window.localStorage.clear()
    await closeAndResetDb()
    await new Promise<void>((resolve) => {
      const req = indexedDB.deleteDatabase(DB_NAME)
      req.onsuccess = () => resolve()
      req.onerror = () => resolve()
      req.onblocked = () => resolve()
    })
  })

  afterEach(async () => {
    await closeAndResetDb()
  })

  it('shows online/offline status and reacts to connectivity events', async () => {
    Object.defineProperty(navigator, 'onLine', {
      configurable: true,
      get: () => true,
    })

    render(
      <MemoryRouter initialEntries={['/farmer']}>
        <Routes>
          <Route element={<FarmerLayout />} path="/farmer">
            <Route element={<div>Home content</div>} index />
          </Route>
        </Routes>
      </MemoryRouter>,
    )

    expect(screen.getByText('ऑनलाइन')).toBeInTheDocument()

    act(() => {
      window.dispatchEvent(new Event('offline'))
    })
    expect(screen.getByText('ऑफलाइन')).toBeInTheDocument()

    act(() => {
      window.dispatchEvent(new Event('online'))
    })
    expect(screen.getByText('ऑनलाइन')).toBeInTheDocument()
  })

  it('displays pending sync count badge when offline reports are queued', async () => {
    await saveReportOffline(
      {
        classId: 'Tomato_Early_blight',
        crop: 'tomato',
        disease: 'earlyBlight',
        confidence: 94,
      },
      'fallback.png',
    )

    render(
      <MemoryRouter initialEntries={['/farmer']}>
        <Routes>
          <Route element={<FarmerLayout />} path="/farmer">
            <Route element={<div>Home content</div>} index />
          </Route>
        </Routes>
      </MemoryRouter>,
    )

    await waitFor(() => {
      expect(screen.getByLabelText('1 सिंक बाकी')).toBeInTheDocument()
    })
  })
})
