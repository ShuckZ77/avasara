import { render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { Scenes } from '@/components/landing/Scenes'
import { sceneDay } from '@/lib/sample-host'
import { Landing } from './Landing'

const show = () => render(<MemoryRouter><Landing /></MemoryRouter>)
const section = (heading: RegExp) => screen.getByRole('heading', { level: 2, name: heading }).closest('section')!

describe('Landing', () => {
  beforeEach(() => { vi.useFakeTimers({ toFake: ['Date'] }); vi.setSystemTime(new Date('2027-01-04T03:30:00Z')) })
  afterEach(() => vi.useRealTimers())

  it('says WhatsApp first, in the owner’s words, under the same headline', () => {
    show()
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Your booking link that lives in your own Google.')
    expect(screen.getByText('Share one link on WhatsApp. People pick a time you are free, and the meeting lands in your own Google Calendar.')).toBeInTheDocument()
  })

  it('explains itself once: who does what in each scene, with no setup time nobody has measured', () => {
    const { container } = show()
    const steps = within(document.getElementById('how')!).getAllByRole('listitem')
    expect(steps.map((s) => within(s).getByRole('heading', { level: 3 }).textContent)).toEqual(['Send one link', 'Pick a time', 'Find it in your calendar'])
    expect(steps.map((s) => s.querySelector('p')!.textContent)).toEqual([expect.stringMatching(/^Youset up once/), expect.stringMatching(/^Theybook in seconds/), expect.stringMatching(/^Younothing left to do/)])
    expect(container).toHaveTextContent(/a few minutes/i)
    expect(container).not.toHaveTextContent(/2 minutes|two minutes|couple of minutes|Together/i)
  })

  it('tells one booking in three scenes: the chat, the pick, the calendar', () => {
    show()
    const scenes = within(section(/Set it up once/))
    expect(scenes.getAllByRole('figure').map((f) => f.getAttribute('aria-label'))).toEqual([
      expect.stringMatching(/WhatsApp chat/), expect.stringMatching(/picks a time/), expect.stringMatching(/Google Calendar/),
    ])
    expect(screen.getByText('Intro call: Tony Stark and Hughie Campbell')).toBeInTheDocument() // the real invite title, host first
    expect(scenes.getAllByText(/10:30/).length).toBeGreaterThanOrEqual(3) // the same meeting in all three
  })

  it('shows six cards, keeps every fact, and labels what is not built yet', () => {
    const { container } = show()
    expect(within(section(/Small details/)).getAllByRole('article')).toHaveLength(6)
    for (const fact of [/QR code/, /reception, classroom or visiting card/, /Google Sheet/, /bookings stay yours/i, /stay with you/, /Zoom, Teams/, /phone or WhatsApp call/, /two lines of code/i, /API/, /private note/i, /own time zone/, /move it themselves/, /email signature/, /No app/]) expect(container).toHaveTextContent(fact)
    expect(screen.getByRole('link', { name: 'See the developers page' })).toHaveAttribute('href', '/developers')
    const ai = screen.getByText('AI assistants can book you').closest('article')!
    expect(ai).toHaveTextContent('Coming soon')
  })

  it('hides nothing until the visitor scrolls', () => {
    const { container } = show()
    expect(container.querySelector('.reveal')).toBeNull()
  })

  it('keeps one joke per section', () => {
    const { container } = show()
    for (const line of [/Never why/, /can finally retire/, /two chairs and a table/, /This seems like one/]) expect(container).toHaveTextContent(line)
    expect(container).not.toHaveTextContent(/arithmetic|may even enjoy|Rarer than it sounds|password to forget|Sundays can stay/)
  })
})

describe('Scenes', () => {
  afterEach(() => vi.unstubAllGlobals())

  it.each([['en-IN', /8:41 pm.*10:30 am.*10 am/], ['en-US', /8:41 PM.*10:30 AM.*10 AM/], ['de-DE', /20:41.*10:30.*10 Uhr/]])('writes every time in the visitor’s own style (%s)', (locale, style) => {
    const Real = Intl.DateTimeFormat
    vi.stubGlobal('Intl', { ...Intl, DateTimeFormat: function (l?: string, o?: Intl.DateTimeFormatOptions) { return new Real(l ?? locale, o) } })
    const { container } = render(<Scenes />)
    const text = container.textContent!.replace(/\s/g, ' ')
    expect(text).toMatch(style)
    const endings = new Set(text.match(/(?<=\d ?)[ap]m\b/gi)?.map((m) => (m === m.toLowerCase() ? 'small' : 'capital')))
    expect(endings.size).toBe(locale === 'de-DE' ? 0 : 1)
  })

  // The calendar picture shows a meeting from 11 to 12, so that hour must really be closed in the picker beside it.
  it.each(['2027-01-04T03:30:00Z', '2027-01-05T20:00:00Z', '2027-02-27T10:00:00Z', '2028-02-29T10:00:00Z'])('on any day shows a coming Tuesday with 10:30 free and 11 to 12 taken (%s)', (now) => {
    const day = sceneDay(new Date(now))
    expect(day.start.getTime()).toBeGreaterThan(Date.parse(now))
    const open = day.days[1].slots.map((s) => s.toISOString().slice(11, 16)) // UTC: India is 5:30 ahead
    expect(new Date(day.start).getUTCDay()).toBe(2)
    expect(open).toContain('05:00')
    expect(open).not.toContain('05:30')
    expect(open).not.toContain('06:00')
  })

  it('is a picture: nothing in it takes focus or clicks', () => {
    render(<Scenes />)
    expect(screen.queryAllByRole('button')).toHaveLength(0)
  })
})
