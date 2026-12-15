import { render, screen } from '@testing-library/react'
import { afterEach, expect, test, vi } from 'vitest'
import { CalendarCard } from './CalendarCard'

const calendarStatus = vi.fn()
vi.mock('@/data/store', () => ({ getStore: () => store }))
const store = { kind: 'supabase', calendarStatus }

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
