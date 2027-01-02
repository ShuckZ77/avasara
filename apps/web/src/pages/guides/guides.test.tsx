import { fireEvent, render, screen, within } from '@testing-library/react'
import type { ComponentType } from 'react'
import { MemoryRouter } from 'react-router-dom'
import { MAX_MEETING_TYPES } from '@core/limits.ts'
import { beforeEach, expect, it, vi } from 'vitest'
import type { HostBooking } from '@/data/store'
import { cancelledText, movedText, reminderText } from '@/lib/host-messages'
import { GUIDES, PUBLIC_PAGES } from '@/lib/seo'
import { pageHtml } from '@/static/render'
import { AppointmentMessages } from './AppointmentMessages'
import { CalendlyAlternative } from './CalendlyAlternative'
import { GoogleCalendarBookingPage } from './GoogleCalendarBookingPage'
import { TutorsAndCoaches } from './TutorsAndCoaches'
import { WhatsAppBookingLink } from './WhatsAppBookingLink'

const show = (Page: ComponentType) => render(<MemoryRouter><Page /></MemoryRouter>)
const page = (path: string) => new DOMParser().parseFromString(pageHtml(path), 'text/html')

it.each(GUIDES)('%s: one h1, plain dashes, and every link leads somewhere', (path) => {
  const doc = page(path)
  expect(doc.querySelectorAll('h1')).toHaveLength(1)
  expect(doc.body.textContent).not.toMatch(/[—–]/)
  for (const a of doc.querySelectorAll('a')) {
    const to = a.getAttribute('href')!
    if (to.startsWith('/')) expect([...Object.keys(PUBLIC_PAGES), '/login', '/demo'], to).toContain(to)
    else expect(to).toMatch(/^https:\/\//)
  }
  const others = [...doc.querySelectorAll('nav[aria-label="More guides"] a')].map((a) => a.getAttribute('href'))
  expect(others.sort()).toEqual(GUIDES.filter((g) => g !== path).sort())
})

it.each([['Calendly', CalendlyAlternative], ['Google', GoogleCalendarBookingPage]] as const)('the %s comparison is a real table with a date and sources', (_, Page) => {
  const { container } = show(Page)
  const table = screen.getByRole('table')
  const tools = within(table).getAllByRole('columnheader').length
  for (const row of within(table).getAllByRole('row').slice(1)) expect(row.querySelectorAll('td')).toHaveLength(tools - 1)
  expect(container.textContent).toContain('Checked on 2 January 2027')
  expect(container.querySelectorAll('a[href^="https://support.google.com/calendar/"]').length).toBeGreaterThan(0)
})

it('answers the two questions people ask about Calendly and Cal.com', () => {
  show(CalendlyAlternative)
  expect(screen.getByRole('heading', { name: 'Is Calendly free?' }).nextElementSibling).toHaveTextContent(/one event type and one calendar/)
  expect(screen.getByRole('heading', { name: 'Is Cal.com still open source?' }).nextElementSibling).toHaveTextContent(/April 2026.*Cal\.diy/)
})

it('gives the real meeting type limit, and a source for the reminders of Cal.com', () => {
  const { container } = show(CalendlyAlternative)
  expect(container.textContent).toContain(`up to ${MAX_MEETING_TYPES} meeting types`)
  expect(screen.getByRole('cell', { name: `Up to ${MAX_MEETING_TYPES}` })).toBeInTheDocument()
  expect(container.textContent).not.toMatch(/as many meeting types/)
  expect(container.querySelector('a[href="https://cal.com/features/workflows"]')).toBeInTheDocument()
})

it('says plainly that the booking is a link and not a bot', () => {
  show(WhatsAppBookingLink)
  expect(screen.getByRole('heading', { name: 'Link or WhatsApp bot?' }).nextElementSibling).toHaveTextContent(/opens in the browser/)
  for (const img of screen.getAllByRole('img', { name: /booking page/ })) {
    expect(img).toHaveAttribute('width')
    expect(img).toHaveAttribute('height')
  }
})

it('uses the words tutors use, and points to no page that does not exist', () => {
  const { container } = show(TutorsAndCoaches)
  expect(container.textContent).toMatch(/Demo class, 30 minutes/)
  expect(container.innerHTML).not.toMatch(/parent-teacher/i)
})

const writeText = vi.fn(async () => {})
beforeEach(() => { writeText.mockClear(); Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText } }) })

it('every message copies exactly what it shows', async () => {
  const { container } = show(AppointmentMessages)
  const texts = [...container.querySelectorAll('pre')].map((p) => p.textContent!)
  expect(texts.length).toBeGreaterThanOrEqual(12)
  expect(new Set(texts).size).toBe(texts.length)
  const buttons = screen.getAllByRole('button', { name: /^Copy / })
  expect(new Set(buttons.map((b) => b.getAttribute('aria-label'))).size).toBe(texts.length)
  fireEvent.click(buttons[0])
  expect(writeText).toHaveBeenCalledWith(texts[0])
  expect(await screen.findByText('Copied')).toBeInTheDocument()
  for (const t of texts) expect(t, t).not.toMatch(/2027|undefined|Invalid|—/)
})

it('the reminder, move and cancel messages are the ones the app writes', () => {
  const { container } = show(AppointmentMessages)
  const b = { guestName: 'Rahul Verma', eventTitle: 'Demo class', meeting: 'Google Meet', start: new Date('2027-01-04T04:30:00Z'), meetUrl: 'LINK' } as HostBooking
  const frame = (t: string) => t
    .replace(/(on|to) (Monday,? 4 January at 10:00\s?am|\[day and date\] at \[time\])/i, '$1 WHEN')
    .replace(/Rahul|\[name\]/, 'NAME').replace(/Demo class|\[appointment\]/, 'WHAT').replace(/Anita$|\[your name\]$/, 'ME').replace(/LINK|\[meeting link\]|\[your booking link\]/, 'URL')
  const shown = [...container.querySelectorAll('pre')].map((p) => frame(p.textContent!))
  for (const text of [
    reminderText(b, 'Anita', 'Asia/Kolkata'), movedText(b, b.start, 'Anita', 'Asia/Kolkata'), cancelledText(b, 'Anita', 'Asia/Kolkata', 'LINK'),
  ]) expect(shown).toContain(frame(text))
})
