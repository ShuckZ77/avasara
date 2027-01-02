import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { expect, test } from 'vitest'
import type { HostBooking } from '@/data/store'
import { BookingItem } from './BookingItem'

const booking = (o: Partial<HostBooking> = {}): HostBooking => ({
  id: 'b', eventTitle: 'Phone consultation', durationMin: 30, meeting: 'Phone call', guestName: 'Rahul Verma', guestEmail: 'rahul@example.com', guestPhone: '+91 98765 43210',
  start: new Date('2027-01-05T04:30:00Z'), end: new Date('2027-01-05T05:00:00Z'), status: 'confirmed', createdAt: new Date('2027-01-01T00:00:00Z'), ...o,
})
const actions = (b: HostBooking) => {
  render(<MemoryRouter><BookingItem b={b} timeZone="Asia/Kolkata" remindAs="Anita Rao" onCancel={() => {}} /></MemoryRouter>)
  return screen.getAllByRole('link').map((a) => a.textContent).filter((t) => t !== 'Move')
}

test('a phone call: Call comes first and dials the number with its country code', () => {
  expect(actions(booking())).toEqual(['Call', 'WhatsApp', 'Remind', 'Email'])
  expect(screen.getByRole('link', { name: /^Call Rahul Verma/ })).toHaveAttribute('href', 'tel:+919876543210')
  expect(screen.getByRole('link', { name: /^WhatsApp Rahul Verma/ })).toHaveAttribute('href', 'https://wa.me/919876543210')
})

test.each(['WhatsApp call', 'Google Meet'])('%s: WhatsApp comes first, and there is no Call', (meeting) => {
  expect(actions(booking({ meeting }))).toEqual(['WhatsApp', 'Remind', 'Email'])
})

test('no number: email only, and the reminder goes by email', () => {
  expect(actions(booking({ meeting: 'Google Meet', guestPhone: undefined }))).toEqual(['Remind', 'Email'])
  expect(screen.getByRole('link', { name: 'Remind Rahul Verma by email' }).getAttribute('href')).toMatch(/^mailto:/)
})

test('the address and number are also there to read', () => {
  actions(booking())
  expect(screen.getByText('rahul@example.com')).toBeInTheDocument()
  expect(screen.getByText('+91 98765 43210')).toBeInTheDocument()
})
