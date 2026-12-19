import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import AssistantPanel from './AssistantPanel.jsx'

describe('CropGuard Saathi (Voice-First AssistantPanel)', () => {
  it('shows language selection screen and switches between Marathi, Hindi, and English', () => {
    render(
      <AssistantPanel
        diagnosis={{ cropEn: 'Soybean', classId: 'unknown', isUncertain: true }}
        initialLanguage="mr"
        isOnline={false}
      />,
    )

    expect(screen.getByText('CropGuard साथी')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /मराठी/i })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /हिन्दी/i })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /English/i })).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: /English/i }))
    expect(screen.getByText('CropGuard Saathi')).toBeInTheDocument()
    expect(screen.getByText(/Safe preliminary care:/i)).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'हिन्दी' }))
    expect(screen.getByText('CropGuard साथी')).toBeInTheDocument()
    expect(screen.getByText(/सुरक्षित सलाह:/i)).toBeInTheDocument()
  })

  it('supports visual answer cards, voice mic fallback, skipping, and investigation completion', async () => {
    render(
      <AssistantPanel
        diagnosis={{ cropEn: 'Tomato', classId: 'unknown', isUncertain: true }}
        initialLanguage="en"
        isOnline={false}
      />,
    )

    // Choose English on language screen
    fireEvent.click(screen.getByRole('button', { name: /English/i }))

    // Verify voice-first mic button & audio controls exist
    const micBtn = screen.getByRole('button', { name: /Tap microphone to speak/i })
    expect(micBtn).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Play/i })).toBeInTheDocument()

    // Clicking mic in jsdom (no Web Speech API) gracefully shows unsupported message
    fireEvent.click(micBtn)
    expect(screen.getByText(/Voice recognition is not supported in this browser/i)).toBeInTheDocument()

    // Answer via visual card
    fireEvent.click(screen.getByRole('button', { name: /Yellow leaves/i }))
    await waitFor(() => {
      expect(
        screen.getByText(/Are these symptoms appearing near the edges/i),
      ).toBeInTheDocument()
    })

    // Skip next question
    fireEvent.click(screen.getByRole('button', { name: /Don't know \/ Skip/i }))
    await waitFor(() => {
      expect(screen.getByText(/Approximately how many plants are affected/i)).toBeInTheDocument()
    })

    // Submit investigation
    fireEvent.click(screen.getByRole('button', { name: /Submit investigation to expert/i }))
    await waitFor(() => {
      expect(screen.getByText(/Investigation ready for expert review/i)).toBeInTheDocument()
      expect(screen.getByRole('button', { name: /Listen to summary/i })).toBeInTheDocument()
    })
  })
})
