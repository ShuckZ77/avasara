import { fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import * as facts from '@/lib/status'
import { Status } from './Status'

const ask = vi.fn<typeof fetch>()
const cloud = () => {
  vi.stubEnv('VITE_DATA_STORE', 'supabase')
  vi.stubEnv('VITE_SUPABASE_URL', 'https://testref.supabase.co')
  vi.stubEnv('VITE_SUPABASE_PUBLISHABLE_KEY', 'sb_publishable_x')
}
const open = () => render(<MemoryRouter><Status /></MemoryRouter>)
const rows = () => screen.queryAllByRole('definition').map((d) => d.textContent)
beforeEach(() => { vi.stubGlobal('fetch', ask.mockReset()); cloud() })
afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); vi.restoreAllMocks() })

const json = (status: number, body: object) => async () => new Response(JSON.stringify(body), { status })
it.each([
  ['all good', json(200, { ok: true, db: 'ok' }), 'Everything is working', ['Working', 'Working', 'Working']],
  ['one host\'s calendar is broken: not everybody\'s problem', json(200, { ok: true, calendars: 'broken' }), 'Everything is working', ['Working', 'Working', 'Working']],
  ['Google setup wrong', json(200, { ok: true, googleSetup: 'wrong' }), "Google Calendar isn't working with Avasara right now", ['Working', 'Working', 'Not working']],
  ['database down', json(503, { ok: false, db: 'down' }), 'Booking has a problem right now', ['Not working', 'Not working', 'Not known']],
  ['no answer', async () => { throw new TypeError('Failed to fetch') }, "We can't check right now", ['Not known', 'Not known', 'Not known']],
  ['any other answer', json(404, {}), "We can't check right now", ['Not known', 'Not known', 'Not known']],
])('%s', async (_name, reply, headline, values) => {
  ask.mockImplementation(reply)
  open()
  expect(await screen.findByText(headline)).toHaveAttribute('role', 'status')
  expect(rows()).toEqual(values)
  expect(ask.mock.calls[0][0]).toBe('https://testref.supabase.co/functions/v1/health')
  expect(document.body.textContent).not.toMatch(/We have been told|Past problems|None recorded/) // nobody is told yet
})

it('offline: no question is asked, and the rows are gone', async () => {
  vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false)
  open()
  expect(await screen.findByText("You're offline")).toBeInTheDocument()
  expect(rows()).toEqual([])
  expect(ask).not.toHaveBeenCalled()
})

it('"Check again" asks once more', async () => {
  ask.mockImplementationOnce(json(503, { ok: false })).mockImplementationOnce(json(200, { ok: true }))
  open()
  await screen.findByText('Booking has a problem right now')
  fireEvent.click(screen.getByRole('button', { name: 'Check again' }))
  expect(await screen.findByText('Everything is working')).toBeInTheDocument()
  expect(ask).toHaveBeenCalledTimes(2)
})

it('a copy without a server says so', () => {
  vi.unstubAllEnvs()
  open()
  expect(screen.getByText('This copy has no server to check.')).toBeInTheDocument()
  expect(ask).not.toHaveBeenCalled()
  expect(screen.getByRole('link', { name: 'Email support' })).toHaveAttribute('href', expect.stringMatching(/^mailto:.+subject=Avasara%20help/))
})

it('once the outside check runs, past problems are listed', () => {
  vi.unstubAllEnvs()
  expect(facts.pastProblems([], '4 January 2027')).toEqual(['None recorded since 4 January 2027.'])
  expect(facts.pastProblems([{ date: '5 January 2027', minutes: 12, text: 'No times were shown.' }], '4 January 2027')).toEqual(['5 January 2027, 12 minutes. No times were shown.'])
  expect(facts.pastProblems([], null)).toEqual([])
})
