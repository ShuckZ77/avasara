import { act, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { DemoCard } from './DemoCard'

// Monday 4 Jan 2027, 08:00 in Kolkata. Host hours 10–13 and 15–18 IST, 2 h notice.
const NOW = new Date('2027-01-04T02:30:00Z')
const IST = 'Asia/Kolkata'

afterEach(() => vi.useRealTimers())

describe('DemoCard', () => {
  it('starts with no time picked and offers the next available time', () => {
    render(<DemoCard now={NOW} timeZone={IST} />)
    expect(screen.getByRole('button', { name: 'Pick a time' })).toBeDisabled()
    expect(screen.getByRole('button', { name: /Next available: Today 10:00/i })).toBeInTheDocument()
    expect(screen.getByText('India Standard Time')).toBeInTheDocument()
  })

  it('books a time, then that time is gone (no double booking)', () => {
    vi.useFakeTimers()
    render(<DemoCard now={NOW} timeZone={IST} />)
    fireEvent.click(screen.getByRole('button', { name: /Next available/ }))
    const book = screen.getByRole('button', { name: /Book 10:00/i })
    fireEvent.click(book)
    expect(screen.getByRole('button', { name: 'Booking…' })).toBeDisabled()

    act(() => vi.advanceTimersByTime(700))
    expect(screen.getByRole('heading', { name: "You're booked" })).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Book another time' }))
    const times = screen.getByRole('group', { name: 'Morning times' })
    expect(times).not.toHaveTextContent(/^10:00/)
    expect(screen.getByRole('button', { name: /Next available: Today 10:30/i })).toBeInTheDocument()
  })

  it('changing day clears the picked time; arrow keys move between days', () => {
    render(<DemoCard now={NOW} timeZone={IST} />)
    fireEvent.click(screen.getByRole('button', { name: /Next available/ }))
    const days = screen.getByRole('group', { name: 'Pick a day' })
    fireEvent.keyDown(days, { key: 'ArrowRight' })
    expect(screen.getByRole('button', { name: 'Pick a time' })).toBeDisabled()
    expect(screen.getByRole('button', { name: /Tuesday, 5 January|Tuesday, January 5/ })).toHaveAttribute('aria-pressed', 'true')
  })

  it("shows the host's time too when the guest is in another zone", () => {
    render(<DemoCard now={NOW} timeZone="America/New_York" />)
    fireEvent.click(screen.getByRole('button', { name: /Next available/ }))
    expect(screen.getByText(/for Priya in India/)).toBeInTheDocument()
    expect(screen.getByText(/Eastern Standard Time/)).toBeInTheDocument()
  })

  it('moves focus into the confirmation and back to the times; hides the card behind it', () => {
    vi.useFakeTimers()
    const { container } = render(<DemoCard now={NOW} timeZone={IST} />)
    fireEvent.click(screen.getByRole('button', { name: /Next available/ }))
    fireEvent.click(screen.getByRole('button', { name: /Book 10:00/i }))
    act(() => vi.advanceTimersByTime(700))
    expect(screen.getByRole('heading', { name: "You're booked" })).toHaveFocus()
    expect(container.querySelector('[inert]')).not.toBeNull()

    fireEvent.click(screen.getByRole('button', { name: 'Book another time' }))
    expect(document.activeElement?.closest('[aria-label$=" times"]')).not.toBeNull()
    expect(container.querySelector('[inert]')).toBeNull()
  })
})
