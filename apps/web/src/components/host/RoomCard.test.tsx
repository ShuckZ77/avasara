import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import type { HostBooking } from '@/data/store'
import { roomLine } from '@/lib/room'
import { RoomCard } from './RoomCard'

const made = (hoursAgo: number) => ({ id: String(hoursAgo), createdAt: new Date(Date.now() - hoursAgo * 3600_000) }) as HostBooking

describe('RoomCard', () => {
  it('counts only the last 24 hours and explains the limits', () => {
    render(<RoomCard bookings={[made(1), made(23), made(25)]} meetingTypes={3} />)
    expect(screen.getByRole('meter', { name: /last 24 hours/ })).toHaveAttribute('aria-valuenow', '2')
    expect(screen.getByRole('meter', { name: 'Meeting types' })).toHaveAttribute('aria-valuemax', '50')
    expect(screen.queryByText(/stops pranks/)).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Good to know' }))
    expect(screen.getByText(/8 times an hour and 15 a day/)).toBeInTheDocument()
  })
  it('the words follow how full it is', () => {
    expect([0, 1, 100, 160, 200].map((n) => roomLine(n, 200).split('.')[0])).toEqual(['All yours', 'Plenty of room left', 'Busy day', 'Nearly there', 'Full for now'])
  })
})
