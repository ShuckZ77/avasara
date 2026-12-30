import { fireEvent, render, screen } from '@testing-library/react'
import { afterEach, expect, test, vi } from 'vitest'
import { CalendarCard } from './CalendarCard'

const calendarStatus = vi.fn()
const mailStatus = vi.fn().mockResolvedValue({ connected: false, notify: false, healthy: false })
vi.mock('@/data/store', () => ({ getStore: () => store }))
const store = { kind: 'supabase', calendarStatus, mailStatus }

afterEach(() => vi.unstubAllEnvs())

test.each([
  ['only the sheet is on', { connected: true, healthy: true, calendar: false, sheetId: 'x'.repeat(30) }, true],
  ['the calendar is on', { connected: true, healthy: true, calendar: true }, true],
  ['access is broken', { connected: true, healthy: false, calendar: true }, true],
  ['nothing is connected', { connected: false, healthy: false, calendar: false }, false],
])('Disconnect Google when %s', async (_name, status, shown) => {
  vi.stubEnv('VITE_GOOGLE_CLIENT_ID', 'id.apps.googleusercontent.com')
  calendarStatus.mockResolvedValue(status)
  render(<CalendarCard />)
  await screen.findByText('Bookings sheet')
  expect(!!screen.queryByRole('button', { name: 'Disconnect Google' })).toBe(shown)
})

test.each([
  ['not set up', { connected: false, notify: false, healthy: false }, /never read your mail/, 'Turn on booking emails'],
  ['on', { connected: true, notify: true, healthy: true, email: 'anita@gmail.com' }, /anita@gmail\.com/, 'Turn off'],
  ['paused', { connected: true, notify: false, healthy: true }, /never read your mail/, 'Turn on booking emails'],
  ['stopped by Google', { connected: true, notify: true, healthy: false }, /Google stopped Avasara/, 'Turn on booking emails'],
  ['before the database change (error)', null, /never read your mail/, 'Turn on booking emails'],
])('Booking emails when %s', async (_name, mail, text, button) => {
  vi.stubEnv('VITE_GOOGLE_CLIENT_ID', 'id.apps.googleusercontent.com')
  calendarStatus.mockResolvedValue({ connected: true, healthy: true, calendar: true })
  if (mail) mailStatus.mockResolvedValueOnce(mail); else mailStatus.mockRejectedValueOnce(new Error('function my_mail_status does not exist'))
  render(<CalendarCard />)
  expect(await screen.findByText(text)).toBeInTheDocument()
  expect(screen.getByRole('button', { name: button })).toBeInTheDocument()
})

test.each([
  ['on', { connected: true, healthy: true, calendar: true, mode: 'avasara' }, /goes into your "Avasara" calendar/, 'Disconnect Google'],
  ['just switched (old permission)', { connected: true, healthy: true, calendar: false, mode: 'avasara' }, /Reconnect once to allow it/, 'Reconnect Google Calendar'],
  ['not connected yet', { connected: false, healthy: false, calendar: false, mode: 'avasara' }, /makes a calendar of its own/, 'Connect Google Calendar'],
])('Avasara calendar mode: %s', async (_name, status, text, button) => {
  vi.stubEnv('VITE_GOOGLE_CLIENT_ID', 'id.apps.googleusercontent.com')
  calendarStatus.mockResolvedValue(status)
  render(<CalendarCard />)
  expect(await screen.findByText(text)).toBeInTheDocument()
  expect(screen.getByRole('button', { name: button })).toBeInTheDocument()
})

test('after Disconnect, the card still knows the Avasara calendar mode (so Connect asks for the right permission)', async () => {
  vi.stubEnv('VITE_GOOGLE_CLIENT_ID', 'id.apps.googleusercontent.com')
  calendarStatus.mockResolvedValue({ connected: true, healthy: true, calendar: true, mode: 'avasara' })
  Object.assign(store, { disconnectCalendar: vi.fn().mockResolvedValue(undefined) })
  render(<CalendarCard />)
  fireEvent.click(await screen.findByRole('button', { name: 'Disconnect Google' }))
  fireEvent.click(await screen.findByRole('button', { name: 'Disconnect' }))
  expect(await screen.findByText(/makes a calendar of its own/)).toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'Connect Google Calendar' })).toBeInTheDocument()
})
