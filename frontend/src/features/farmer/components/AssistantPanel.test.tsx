import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import AssistantPanel from './AssistantPanel.jsx'

describe('AssistantPanel', () => {
  it('supports Marathi, Hindi, and English switching and displays safe preliminary guidance', () => {
    render(
      <AssistantPanel
        diagnosis={{ cropEn: 'Soybean', classId: 'unknown', isUncertain: true }}
        initialLanguage="mr"
        isOnline={false}
      />,
    )

    expect(screen.getByText('CropGuard सहाय्यक')).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'हिन्दी' }))
    expect(screen.getByText('CropGuard सहायक')).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'EN' }))
    expect(screen.getByText('CropGuard Assistant')).toBeInTheDocument()
    expect(screen.getByText(/Safe preliminary care:/i)).toBeInTheDocument()
  })

  it('supports adaptive offline conversation, skipping questions, and finalizing investigation', async () => {
    render(
      <AssistantPanel
        diagnosis={{ cropEn: 'Tomato', classId: 'unknown', isUncertain: true }}
        initialLanguage="en"
        isOnline={false}
      />,
    )

    // Answer first question via quick reply
    fireEvent.click(screen.getByRole('button', { name: 'Yellow patches' }))
    await waitFor(() => {
      expect(
        screen.getByText(/Are these symptoms appearing on the edges of the leaves/i),
      ).toBeInTheDocument()
    })

    // Skip next question
    fireEvent.click(screen.getByRole('button', { name: /Don't know \/ Skip/i }))
    await waitFor(() => {
      expect(screen.getByText(/Approximately how many plants/i)).toBeInTheDocument()
    })

    // Complete investigation
    fireEvent.click(screen.getByRole('button', { name: /Complete & submit investigation/i }))
    await waitFor(() => {
      expect(screen.getByText(/Status: Awaiting Officer Review/i)).toBeInTheDocument()
    })
  })
})
