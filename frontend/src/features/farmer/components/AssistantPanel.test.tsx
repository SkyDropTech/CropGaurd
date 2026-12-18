import { fireEvent, render, screen } from '@testing-library/react'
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
})
