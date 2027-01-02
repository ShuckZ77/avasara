import { fireEvent, render, screen } from '@testing-library/react'
import { afterEach, expect, test, vi } from 'vitest'
import { useGoogle } from '@/hooks/useGoogle'
import { CalendarCard } from './CalendarCard'

const Card = () => <CalendarCard google={useGoogle()} />

const calendarStatus = vi.fn()
const reminders = vi.fn().mockResolvedValue({ email: 60, popup: null })
const saveReminders = vi.fn().mockResolvedValue(undefined)
vi.mock('@/data/store', () => ({ getStore: () => store }))
const store = { kind: 'supabase', calendarStatus, reminders, saveReminders }

afterEach(() => vi.unstubAllEnvs())

test.each([
  ['only the sheet is on', { connected: true, healthy: true, calendar: false, sheetId: 'x'.repeat(30) }, true],
  ['the calendar is on', { connected: true, healthy: true, calendar: true }, true],
  ['access is broken', { connected: true, healthy: false, calendar: true }, true],
  ['nothing is connected', { connected: false, healthy: false, calendar: false }, false],
])('Disconnect Google when %s', async (_name, status, shown) => {
  vi.stubEnv('VITE_GOOGLE_CLIENT_ID', 'id.apps.googleusercontent.com')
  calendarStatus.mockResolvedValue(status)
  render(<Card />)
  await screen.findByText('Bookings sheet')
  expect(!!screen.queryByRole('button', { name: 'Disconnect Google' })).toBe(shown)
})

test('more busy calendars: only once the database can save them (0017)', async () => {
  vi.stubEnv('VITE_GOOGLE_CLIENT_ID', 'id.apps.googleusercontent.com')
  const on = { connected: true, healthy: true, calendar: true, mode: 'avasara' }
  calendarStatus.mockResolvedValue(on)
  const { unmount } = render(<Card />)
  await screen.findByText('Bookings sheet')
  expect(screen.queryByText('Calendars that block your time')).toBeNull()
  unmount()
  calendarStatus.mockResolvedValue({ ...on, busyCalendars: 0 })
  render(<Card />)
  expect(await screen.findByText('Calendars that block your time')).toBeInTheDocument()
})

test('reminders: shown once the calendar is on, saved as soon as they change', async () => {
  vi.stubEnv('VITE_GOOGLE_CLIENT_ID', 'id.apps.googleusercontent.com')
  calendarStatus.mockResolvedValue({ connected: true, healthy: true, calendar: true, mode: 'avasara' })
  render(<Card />)
  const email = await screen.findByLabelText('Email')
  expect(email).toHaveValue('60')
  expect(screen.getByLabelText('Phone and computer alert')).toHaveValue('')
  fireEvent.change(email, { target: { value: '1440' } })
  expect(saveReminders).toHaveBeenCalledWith({ email: 1440, popup: null })
  expect(await screen.findByText(/Saved/)).toBeInTheDocument()
  fireEvent.change(screen.getByLabelText('Phone and computer alert'), { target: { value: '10' } })
  expect(saveReminders).toHaveBeenLastCalledWith({ email: 1440, popup: 10 })
})

test('reminders: hidden while the calendar is off, and before the database change', async () => {
  vi.stubEnv('VITE_GOOGLE_CLIENT_ID', 'id.apps.googleusercontent.com')
  calendarStatus.mockResolvedValue({ connected: false, healthy: false, calendar: false, mode: 'avasara' })
  const { unmount } = render(<Card />)
  await screen.findByText('Bookings sheet')
  expect(screen.queryByLabelText('Email')).toBeNull()
  unmount()
  calendarStatus.mockResolvedValue({ connected: true, healthy: true, calendar: true, mode: 'avasara' })
  reminders.mockResolvedValueOnce(undefined)
  render(<Card />)
  await screen.findByText(/goes into your "Avasara" calendar/)
  expect(screen.queryByLabelText('Email')).toBeNull()
})

test('no booking emails any more: Avasara never asks for Gmail', async () => {
  vi.stubEnv('VITE_GOOGLE_CLIENT_ID', 'id.apps.googleusercontent.com')
  calendarStatus.mockResolvedValue({ connected: true, healthy: true, calendar: true, mode: 'avasara' })
  render(<Card />)
  await screen.findByText('Bookings sheet')
  expect(screen.queryByText('Booking emails')).toBeNull()
  expect(screen.queryByRole('button', { name: /booking emails/i })).toBeNull()
})

test.each([
  ['on', { connected: true, healthy: true, calendar: true, mode: 'avasara' }, /goes into your "Avasara" calendar/, 'Disconnect Google'],
  ['just switched (old permission)', { connected: true, healthy: true, calendar: false, mode: 'avasara' }, /Reconnect once to allow it/, 'Reconnect Google Calendar'],
  ['not connected yet', { connected: false, healthy: false, calendar: false, mode: 'avasara' }, /makes a calendar of its own/, 'Connect Google Calendar'],
])('Avasara calendar mode: %s', async (_name, status, text, button) => {
  vi.stubEnv('VITE_GOOGLE_CLIENT_ID', 'id.apps.googleusercontent.com')
  calendarStatus.mockResolvedValue(status)
  render(<Card />)
  expect(await screen.findByText(text)).toBeInTheDocument()
  expect(screen.getByRole('button', { name: button })).toBeInTheDocument()
})

test('after Disconnect, the card still knows the Avasara calendar mode (so Connect asks for the right permission)', async () => {
  vi.stubEnv('VITE_GOOGLE_CLIENT_ID', 'id.apps.googleusercontent.com')
  calendarStatus.mockResolvedValue({ connected: true, healthy: true, calendar: true, mode: 'avasara' })
  Object.assign(store, { disconnectCalendar: vi.fn().mockResolvedValue(true) })
  render(<Card />)
  fireEvent.click(await screen.findByRole('button', { name: 'Disconnect Google' }))
  fireEvent.click(await screen.findByRole('button', { name: 'Disconnect' }))
  expect(await screen.findByText(/makes a calendar of its own/)).toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'Connect Google Calendar' })).toBeInTheDocument()
  expect(screen.queryByText(/Google didn't confirm/)).toBeNull()
})

test('Disconnect when Google does not confirm: shows where to remove Avasara', async () => {
  vi.stubEnv('VITE_GOOGLE_CLIENT_ID', 'id.apps.googleusercontent.com')
  calendarStatus.mockResolvedValue({ connected: true, healthy: true, calendar: true })
  Object.assign(store, { disconnectCalendar: vi.fn().mockResolvedValue(false) })
  render(<Card />)
  fireEvent.click(await screen.findByRole('button', { name: 'Disconnect Google' }))
  fireEvent.click(await screen.findByRole('button', { name: 'Disconnect' }))
  expect(await screen.findByText(/Google didn't confirm. Remove Avasara yourself:/)).toBeInTheDocument()
  expect(screen.getByRole('link', { name: 'myaccount.google.com/connections' })).toHaveAttribute('href', 'https://myaccount.google.com/connections')
  expect(screen.getByRole('button', { name: 'Connect Google Calendar' })).toBeInTheDocument() // disconnected on our side
})

test.each([
  ['on', { connected: true, healthy: true, calendar: true }, true],
  ['off', { connected: false, healthy: false, calendar: false }, false],
])('calendar %s: says to move or cancel from Avasara only when it matters', async (_name, status, shown) => {
  vi.stubEnv('VITE_GOOGLE_CLIENT_ID', 'id.apps.googleusercontent.com')
  calendarStatus.mockResolvedValue(status)
  render(<Card />)
  await screen.findByText('Bookings sheet')
  expect(!!screen.queryByText(/Move or cancel from Avasara, not in Google Calendar/)).toBe(shown)
})
