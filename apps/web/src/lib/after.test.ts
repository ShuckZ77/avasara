import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { HostBooking } from '@/data/store'
import { agenda, notMarked } from './agenda'
import { bookFor } from './book-next'
import { missedText, nextText, offerText, thanksText, waNumber } from './host-messages'
import { firstName } from './first-name'
import { icsFile } from './ics'
import { insights } from './insights'
import { noteOpened, openedAt } from './reminded'

const IST = 'Asia/Kolkata', DAY = 86_400_000
const at = (iso: string, o: Partial<HostBooking> = {}): HostBooking => {
  const start = new Date(iso)
  return { id: iso, eventTitle: 'Demo class', durationMin: 30, meeting: 'Google Meet', guestName: 'Asha Rao', guestEmail: 'asha@example.com', start, end: new Date(+start + 18e5), status: 'confirmed', createdAt: start, attended: null, ...o }
}
const ids = (l: HostBooking[]) => l.map((b) => b.id)

describe('today and tomorrow, in the host\'s time zone', () => {
  it('splits at the host\'s midnight, not at UTC or the browser\'s', () => {
    const now = Date.parse('2027-01-04T17:00:00Z') // Mon 10:30 PM in India
    const a = agenda([at('2027-01-04T18:00:00Z'), at('2027-01-04T18:30:00Z'), at('2027-01-05T18:29:00Z'), at('2027-01-05T18:30:00Z')], now, IST)
    expect(ids(a.today)).toEqual(['2027-01-04T18:00:00Z'])
    expect(ids(a.tomorrow)).toEqual(['2027-01-04T18:30:00Z', '2027-01-05T18:29:00Z'])
    expect(a.later?.id).toBe('2027-01-05T18:30:00Z')
  })
  it('a clock change: the 25-hour day is still one day', () => {
    const tz = 'America/New_York' // clocks go back on Sun 7 Nov 2027
    const a = agenda([at('2027-11-07T03:59:00Z'), at('2027-11-07T04:00:00Z'), at('2027-11-08T04:59:00Z'), at('2027-11-08T05:00:00Z')], Date.parse('2027-11-06T15:00:00Z'), tz)
    expect([ids(a.today), ids(a.tomorrow), a.later?.id]).toEqual([['2027-11-07T03:59:00Z'], ['2027-11-07T04:00:00Z', '2027-11-08T04:59:00Z'], '2027-11-08T05:00:00Z'])
  })
  it('leaves out what is over or cancelled; one running since before midnight is today\'s', () => {
    const a = agenda([at('2027-01-04T18:20:00Z'), at('2027-01-04T15:00:00Z'), at('2027-01-05T05:00:00Z', { status: 'cancelled' })], Date.parse('2027-01-04T18:40:00Z'), IST)
    expect(ids(a.today)).toEqual(['2027-01-04T18:20:00Z'])
    expect(a.tomorrow).toEqual([])
  })
})

it('"not marked" counts only what ended in the last 14 days, and nothing while the database can\'t keep marks', () => {
  const now = Date.parse('2027-01-20T00:00:00Z'), ago = (d: number, o = {}) => at(new Date(now - d * DAY).toISOString(), o)
  const list = [ago(1), ago(13.9), ago(14.1), ago(-1), ago(2, { attended: true }), ago(3, { attended: undefined }), ago(4, { status: 'cancelled' })]
  expect(notMarked(list, now)).toEqual(list.slice(0, 2))
})

describe('messages', () => {
  const b = at('2027-01-04T04:30:00Z'), LINK = 'https://x.io/u/anita', later = new Date('2027-01-06T04:30:00Z')
  it('a thank-you in the owner\'s words; a later one names the day', () => {
    expect(thanksText(b, IST, LINK, new Date('2027-01-04T10:00:00Z'))).toBe(`Thank you for today, Asha. To book again: ${LINK}`)
    expect(thanksText(b, IST, LINK, later)).toBe(`Thank you for our Demo class on Mon 4 Jan, Asha. To book again: ${LINK}`)
  })
  it('missed each other, without blame', () => {
    expect(missedText(b, IST, LINK, new Date('2027-01-04T10:00:00Z'))).toBe(`Hi Asha, we missed each other for our Demo class today. Pick another time here: ${LINK}`)
    expect(missedText(b, IST, LINK, later)).toContain('our Demo class on Mon 4 Jan. Pick')
  })
  it('the next one has the time, its zone and the private link', () => {
    expect(nextText('Rahul Verma', 'Demo class', new Date('2027-01-11T05:30:00Z'), IST, 'https://x.io/b/1#t').replace(/\s/g, ' ')).toMatch(/^Hi Rahul, your next Demo class is on Mon 11 Jan, 11:00 (AM|am) \(India Standard Time\)\. To move or cancel: https:\/\/x\.io\/b\/1#t$/)
  })
  it('offered times: each one, the zone, the link, and that they are not held', () => {
    const t = offerText({ title: 'Demo class', durationMin: 30 }, [new Date('2027-01-11T05:30:00Z'), new Date('2027-01-12T05:30:00Z')], IST, LINK)
    expect(t).toMatch(/- Mon 11 Jan, 11:00.*\n- Tue 12 Jan, 11:00.*\n\(India Standard Time\)/)
    expect(t).toContain(`Book one here: ${LINK}`)
    expect(t).toContain("I can't hold these times")
    expect(offerText({ title: 'Demo class', durationMin: 30 }, [new Date('2027-01-11T05:30:00Z')], IST, LINK)).toContain('at this time:')
  })
  it('offered times on both sides of a clock change: each names its own zone', () => {
    const t = offerText({ title: 'Demo class', durationMin: 30 }, [new Date('2027-03-12T15:00:00Z'), new Date('2027-03-15T14:00:00Z')], 'America/New_York', LINK)
    expect(t).toMatch(/- Fri 12 Mar, 10:00.* \(Eastern Standard Time\)\n- Mon 15 Mar, 10:00.* \(Eastern Daylight Time\)\n\n/)
  })
  it.each([
    ['+91 98765 43210', IST, '919876543210'], ['98765 43210', IST, '919876543210'], ['098765-43210', IST, '919876543210'], ['+91 098765 43210', IST, '919876543210'],
    ['0091 98765 43210', IST, '919876543210'], ['919876543210', IST, '919876543210'], ['9198765432', IST, '919198765432'],
    ['+65 9123 4567', IST, '6591234567'], ['+1 (718) 555-1234', IST, '17185551234'], ['0044 7700 900123', IST, '447700900123'],
    ['917 555 1234', 'America/New_York', '9175551234'], ['020 7946 0958', 'Europe/London', ''], ['+91 ', IST, ''], [undefined, IST, ''],
  ])('the number for WhatsApp: %s in %s', (phone, tz, want) => { expect(waNumber(phone, tz)).toBe(want) })
  it.each([['Asha Rao', 'Asha'], [' Asha  Rao', 'Asha'], ['Dr. Asha Rao', 'Dr. Asha'], ['K. Rahul Verma', 'K. Rahul'], ['A R Rahman', 'A R Rahman'], ['Md Imran Khan', 'Md Imran'], ['Jo Smith', 'Jo'], ['K.', 'K.'], ['आशा राव', 'आशा']])('greets %s as %s', (name, want) => { expect(firstName(name)).toBe(want) })
})

it('calendar file: a reminder an hour before, inside the event, every line folded and ended with CRLF', () => {
  const f = icsFile({ uid: 'x', start: new Date('2027-01-04T04:30:00Z'), end: new Date('2027-01-04T05:00:00Z'), title: `Demo, class; ${'क'.repeat(60)}`, description: 'd' })
  expect(f).toContain('BEGIN:VALARM\r\nACTION:DISPLAY\r\nDESCRIPTION:Demo\\, class\\; ')
  expect(f).toContain('\r\nTRIGGER:-PT1H\r\nEND:VALARM\r\nEND:VEVENT\r\n')
  expect(f.replaceAll('\r\n', '')).not.toMatch(/[\r\n]/)
  for (const line of f.split('\r\n')) expect(new TextEncoder().encode(line).length).toBeLessThanOrEqual(75)
})

describe('a reminder that was opened', () => {
  beforeEach(() => { localStorage.clear(); vi.useFakeTimers({ toFake: ['Date'], now: new Date('2027-01-04T04:42:00Z') }) })
  afterEach(() => { vi.useRealTimers(); vi.restoreAllMocks() })
  it('is remembered until the meeting is over, and not for a new time', () => {
    const b = at('2027-01-05T04:30:00Z')
    expect(openedAt(b)).toBeNull()
    noteOpened(b)
    expect(openedAt(b)).toBe(Date.now())
    expect(openedAt({ ...b, start: new Date('2027-01-06T04:30:00Z') })).toBeNull()
    vi.setSystemTime(new Date('2027-01-05T05:00:01Z'))
    expect(openedAt(b)).toBeNull()
    expect(localStorage.getItem('avasara-reminded')).toBeNull() // gone without another tap
  })
  it('broken or blocked storage breaks nothing', () => {
    localStorage.setItem('avasara-reminded', '{nope')
    expect(openedAt(at('2027-01-05T04:30:00Z'))).toBeNull()
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('blocked') })
    expect(noteOpened(at('2027-01-05T04:30:00Z'))).toBe(Date.now())
  })
})

describe('insights', () => {
  const now = new Date('2027-01-31T06:00:00Z')
  const past = (d: number, attended?: boolean | null, o = {}) => at(new Date(+now - d * DAY).toISOString(), { attended, ...o })
  it('came, didn\'t come and not marked, over 8 weeks; nothing before the first mark', () => {
    expect(insights([past(1, null)], [], now, IST).attendance).toBeNull()
    expect(insights([past(1, undefined)], [], now, IST).attendance).toBeNull()
    expect(insights([past(1, true), past(2, false), past(3, null), past(60, true), past(-1, null), past(2, true, { status: 'cancelled' })], [], now, IST).attendance).toEqual({ came: 1, missed: 1, notMarked: 1 })
  })
  it('bookings the host made don\'t count as visits that book', () => {
    const views = [{ day: '2027-01-20', src: '', views: 10 }]
    expect(insights([past(1), past(2, null, { source: 'host' })], views, now, IST)).toMatchObject({ bookings: { now: 2 }, conversion: 10 })
  })
})

it('Book next finds the same meeting while guests can still book it', () => {
  const type = { id: 'e', hostId: 'h', slug: 'demo-class', title: 'Demo class', durationMin: 30, meeting: 'Google Meet', active: true }
  const b = at('2027-01-04T04:30:00Z', { guestPhone: '+91 98765 43210' })
  expect(bookFor(b, [{ ...type, slug: 'long', durationMin: 60 }, type])).toEqual({ name: 'Asha Rao', email: 'asha@example.com', phone: '+91 98765 43210', slug: 'demo-class' })
  expect(bookFor(b, [{ ...type, active: false }])).toBeNull()
})
