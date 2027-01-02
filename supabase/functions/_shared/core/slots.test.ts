import { describe, expect, it } from 'vitest'
import { checkBookable } from './booking.ts'
import { buildSlots } from './slots.ts'
import { toZoned, zonedToUtc } from './tz.ts'
import type { BookedRange, EventRules, SlotInput } from './types.ts'

const IST = 'Asia/Kolkata'
const NY = 'America/New_York'
const at = (date: string, time: string, tz = IST) => zonedToUtc(date, time, tz)
const range = (date: string, s: string, e: string, tz = IST) => ({ start: at(date, s, tz), end: at(date, e, tz) })
const local = (d: Date, tz = IST) => toZoned(d, tz).time

// Monday 4 Jan 2027, host in Kolkata, 09:00–12:00, 30-minute calls.
const MON = '2027-01-04'
function input(over: Partial<SlotInput> = {}): SlotInput {
  return {
    rules: { durationMin: 30 },
    hostTimeZone: IST,
    weeklyHours: [{ weekday: 1, start: '09:00', end: '12:00' }],
    busy: [],
    bookings: [],
    from: at(MON, '00:00'),
    to: at(MON, '24:00'),
    now: at('2027-01-01', '08:00'),
    ...over,
  }
}
const freeTimes = (i: SlotInput) => buildSlots(i).free.map((s) => local(s.start, i.hostTimeZone))
const hiddenMap = (i: SlotInput) =>
  Object.fromEntries(buildSlots(i).hidden.map((h) => [local(h.start, i.hostTimeZone), h.reason]))

describe('buildSlots', () => {
  it('steps through working hours in the host time zone, returning UTC', () => {
    const { free, hidden } = buildSlots(input())
    expect(free.map((s) => local(s.start))).toEqual(['09:00', '09:30', '10:00', '10:30', '11:00', '11:30'])
    expect(free[0].start.toISOString()).toBe('2027-01-04T03:30:00.000Z')
    expect(free[0].end.toISOString()).toBe('2027-01-04T04:00:00.000Z')
    expect(hidden).toEqual([])
  })

  it('days without hours have no slots (weekend)', () => {
    expect(freeTimes(input({ from: at('2027-01-03', '00:00'), to: at('2027-01-03', '24:00') }))).toEqual([])
  })

  it('supports several ranges in a day (lunch break)', () => {
    const i = input({ weeklyHours: [{ weekday: 1, start: '09:00', end: '10:00' }, { weekday: 1, start: '14:00', end: '15:00' }] })
    expect(freeTimes(i)).toEqual(['09:00', '09:30', '14:00', '14:30'])
  })

  it('outside_hours: event length that does not divide the window evenly', () => {
    const i = input({ rules: { durationMin: 45 }, weeklyHours: [{ weekday: 1, start: '09:00', end: '11:00' }] })
    expect(freeTimes(i)).toEqual(['09:00', '09:45'])
    expect(hiddenMap(i)).toEqual({ '10:30': 'outside_hours' })
  })

  it('min_notice: hides past and too-soon times; exactly at the limit is allowed', () => {
    const i = input({ rules: { durationMin: 30, minNoticeMin: 60 }, now: at(MON, '09:10') })
    expect(freeTimes(i)).toEqual(['10:30', '11:00', '11:30'])
    expect(hiddenMap(i)).toEqual({ '09:00': 'min_notice', '09:30': 'min_notice', '10:00': 'min_notice' })

    const edge = input({ rules: { durationMin: 30, minNoticeMin: 60 }, now: at(MON, '09:00') })
    expect(freeTimes(edge)[0]).toBe('10:00')
  })

  it('booked: overlaps an Avasara booking', () => {
    const i = input({ bookings: [range(MON, '10:00', '10:30')] })
    expect(hiddenMap(i)).toEqual({ '10:00': 'booked' })
  })

  it('google_busy: overlaps a busy block from the calendar', () => {
    const i = input({ busy: [range(MON, '10:15', '10:45')] })
    expect(hiddenMap(i)).toEqual({ '10:00': 'google_busy', '10:30': 'google_busy' })
  })

  it('back-to-back with a busy block is fine when there are no buffers', () => {
    const i = input({ busy: [range(MON, '09:30', '10:00')] })
    expect(freeTimes(i)).toContain('10:00')
    expect(freeTimes(i)).toContain('09:00')
  })

  it('buffer: before and after buffers keep space around busy blocks', () => {
    const i = input({ rules: { durationMin: 30, intervalMin: 30, bufferBeforeMin: 10, bufferAfterMin: 15 }, busy: [range(MON, '10:00', '10:30')] })
    expect(hiddenMap(i)).toEqual({ '09:30': 'buffer', '10:00': 'google_busy', '10:30': 'buffer' })
  })

  it('buffer applies to Avasara bookings too', () => {
    const i = input({ rules: { durationMin: 30, intervalMin: 30, bufferAfterMin: 15 }, bookings: [range(MON, '11:00', '11:30')] })
    expect(hiddenMap(i)['10:30']).toBe('buffer')
  })

  it('daily_cap: once the cap is reached the rest of that day is hidden, other days are not', () => {
    const i = input({
      rules: { durationMin: 30, dailyCap: 1 },
      weeklyHours: [1, 2].map((weekday) => ({ weekday, start: '09:00', end: '10:00' })),
      bookings: [range(MON, '09:00', '09:30')],
      to: at('2027-01-05', '24:00'),
    })
    const r = buildSlots(i)
    expect(r.hidden.map((h) => [toZoned(h.start, IST).date, local(h.start), h.reason])).toEqual([
      [MON, '09:00', 'booked'],
      [MON, '09:30', 'daily_cap'],
    ])
    expect(r.free.map((s) => toZoned(s.start, IST).date)).toEqual(['2027-01-05', '2027-01-05'])
  })

  it('all-day busy event hides the whole day', () => {
    const i = input({ busy: [{ start: at(MON, '00:00'), end: at('2027-01-05', '00:00') }] })
    expect(freeTimes(i)).toEqual([])
    expect(new Set(Object.values(hiddenMap(i)))).toEqual(new Set(['google_busy']))
  })

  it('date override: a day off, and custom hours', () => {
    expect(freeTimes(input({ overrides: [{ date: MON, ranges: [] }] }))).toEqual([])
    expect(freeTimes(input({ overrides: [{ date: MON, ranges: [{ start: '16:00', end: '17:00' }] }] }))).toEqual(['16:00', '16:30'])
  })

  it('booking window: nothing beyond now + windowDays', () => {
    const i = input({
      rules: { durationMin: 30, windowDays: 3 },
      weeklyHours: [0, 1, 2, 3, 4, 5, 6].map((weekday) => ({ weekday, start: '09:00', end: '10:00' })),
      now: at(MON, '08:00'),
      from: at(MON, '00:00'),
      to: at('2027-01-20', '00:00'),
    })
    const days = new Set(buildSlots(i).free.map((s) => toZoned(s.start, IST).date))
    expect([...days]).toEqual(['2027-01-04', '2027-01-05', '2027-01-06'])
  })

  it('custom interval: 60-minute calls every 30 minutes', () => {
    expect(freeTimes(input({ rules: { durationMin: 60, intervalMin: 30 } }))).toEqual(['09:00', '09:30', '10:00', '10:30', '11:00'])
  })

  it('rejects a zero duration', () => {
    expect(() => buildSlots(input({ rules: { durationMin: 0 } }))).toThrow()
  })
})

describe('time zones and DST', () => {
  it('New York host keeps 09:00 local across the March and November changes', () => {
    const hours = [{ weekday: 1, start: '09:00', end: '10:00' }, { weekday: 5, start: '09:00', end: '10:00' }]
    const run = (date: string) =>
      buildSlots(input({ hostTimeZone: NY, weeklyHours: hours, from: at(date, '00:00', NY), to: at(date, '24:00', NY), now: at('2027-01-01', '00:00') }))
        .free[0].start.toISOString()
    expect(run('2027-03-12')).toBe('2027-03-12T14:00:00.000Z') // Fri, EST
    expect(run('2027-03-15')).toBe('2027-03-15T13:00:00.000Z') // Mon, EDT
    expect(run('2027-11-05')).toBe('2027-11-05T13:00:00.000Z') // Fri, EDT
    expect(run('2027-11-08')).toBe('2027-11-08T14:00:00.000Z') // Mon, EST
  })

  it('Kolkata host, New York guest: same UTC slot shows an hour apart across the US change', () => {
    const hours = [1, 5].map((weekday) => ({ weekday, start: '19:00', end: '19:30' }))
    const slot = (date: string) =>
      buildSlots(input({ weeklyHours: hours, from: at(date, '00:00'), to: at(date, '24:00'), now: at('2027-01-01', '00:00') })).free[0].start
    const before = slot('2027-03-12')
    const after = slot('2027-03-15')
    expect([before, after].map((d) => d.toISOString().slice(11, 16))).toEqual(['13:30', '13:30'])
    expect(toZoned(before, NY)).toMatchObject({ date: '2027-03-12', time: '08:30' })
    expect(toZoned(after, NY)).toMatchObject({ date: '2027-03-15', time: '09:30' })

    const nov = slot('2027-11-08')
    expect(toZoned(nov, NY).time).toBe('08:30')
  })

  it('host-local day boundary: an 08:00 Kolkata slot is the previous evening in New York', () => {
    const hours = [{ weekday: 1, start: '08:00', end: '08:30' }]
    const s = buildSlots(input({ weeklyHours: hours })).free[0].start
    expect(toZoned(s, IST).date).toBe('2027-01-04')
    expect(toZoned(s, NY)).toMatchObject({ date: '2027-01-03', time: '21:30' })
  })
})

describe('input edge cases (independent review)', () => {
  it('overnight hours run past midnight', () => {
    const i = input({ weeklyHours: [{ weekday: 1, start: '23:00', end: '01:00' }], to: at('2027-01-05', '24:00') })
    const r = buildSlots(i).free.map((s) => `${toZoned(s.start, IST).date} ${local(s.start)}`)
    expect(r).toEqual(['2027-01-04 23:00', '2027-01-04 23:30', '2027-01-05 00:00', '2027-01-05 00:30'])
  })

  it('overlapping hour rows do not duplicate slots', () => {
    const i = input({ weeklyHours: [{ weekday: 1, start: '09:00', end: '10:30' }, { weekday: 1, start: '10:00', end: '11:00' }] })
    expect(freeTimes(i)).toEqual(['09:00', '09:30', '10:00', '10:30'])
  })

  it('Sydney host keeps the 16:00 slot on the day before the October clock change', () => {
    const SYD = 'Australia/Sydney'
    const i = input({
      hostTimeZone: SYD,
      weeklyHours: [{ weekday: 6, start: '09:00', end: '17:00' }],
      from: at('2026-10-03', '00:00', SYD),
      to: at('2026-10-03', '24:00', SYD),
      now: at('2026-09-01', '00:00', SYD),
    })
    expect(buildSlots(i).free.map((s) => toZoned(s.start, SYD).time)).toContain('16:30')
    expect(buildSlots(i).free).toHaveLength(16)
  })
})

describe('breaks count both ways', () => {
  const ten = (o: Partial<BookedRange> = {}): BookedRange => ({ ...range(MON, '10:00', '11:00'), ...o })
  const on = (rules: Partial<EventRules>, ...bookings: BookedRange[]) =>
    input({ rules: { durationMin: 60, ...rules }, weeklyHours: [{ weekday: 1, start: '09:00', end: '15:00' }], bookings })

  it('the break after a booking hides the time right after it', () => {
    expect(freeTimes(on({ bufferAfterMin: 15 }, ten({ bufferAfterMin: 15 })))).toEqual(['11:30', '12:45', '14:00'])
    expect(freeTimes(on({ bufferAfterMin: 15, intervalMin: 15 }, ten({ bufferAfterMin: 15 })))[0]).toBe('11:15')
  })
  it('the gap is the longer of the two breaks, never their sum', () => {
    expect(freeTimes(on({ bufferBeforeMin: 15, intervalMin: 15 }, ten({ bufferAfterMin: 15 }))).slice(0, 2)).toEqual(['09:00', '11:15'])
  })
  it('two meeting types: each booking keeps the break of its own type', () => {
    expect(freeTimes(on({}, ten({ bufferAfterMin: 10 })))).toEqual(['09:00', '12:00', '13:00', '14:00'])
    expect(freeTimes(on({}, ten({ bufferBeforeMin: 5 })))).toEqual(['11:00', '12:00', '13:00', '14:00'])
  })
  it('no breaks: back to back is fine', () => {
    expect(freeTimes(on({}, ten()))).toEqual(['09:00', '11:00', '12:00', '13:00', '14:00'])
  })
  it('the check before saving agrees with the list', () => {
    const i = on({ bufferAfterMin: 15, intervalMin: 60 }, ten({ bufferAfterMin: 15 }))
    expect(checkBookable(i, at(MON, '11:00'))).toMatchObject({ ok: false, code: 'AVA-3001', reason: 'buffer' })
    for (const s of buildSlots(i).free) expect(checkBookable(i, s.start)).toMatchObject({ ok: true })
  })
})

describe('start times leave room for the break', () => {
  /** 9 to 5, each guest takes the first (or last) free time until the day is full. */
  function fullDay(rules: EventRules, pick: 0 | -1 = 0): string[] {
    const bookings: BookedRange[] = []
    for (;;) {
      const next = buildSlots(input({ rules, weeklyHours: [{ weekday: 1, start: '09:00', end: '17:00' }], bookings })).free.at(pick)
      if (!next) return bookings.map((b) => local(b.start))
      bookings.push({ ...next, bufferBeforeMin: rules.bufferBeforeMin, bufferAfterMin: rules.bufferAfterMin })
    }
  }
  it.each([['Coaching', 60, 15, 6], ['Demo class', 30, 10, 12], ['Doctor visit', 15, 5, 24], ['Interview', 45, 15, 8]])('%s, %i + %i min: %i a day', (_name, durationMin, bufferAfterMin, most) => {
    expect(fullDay({ durationMin, bufferAfterMin })).toHaveLength(most)
    expect(fullDay({ durationMin, bufferAfterMin }, -1)).toHaveLength(most)
  })
  it('steps by the longer of the two breaks', () => {
    expect(fullDay({ durationMin: 60, bufferBeforeMin: 15, bufferAfterMin: 10 }).slice(0, 3)).toEqual(['09:00', '10:15', '11:30'])
  })
  it('a stored interval still wins', () => {
    expect(freeTimes(input({ rules: { durationMin: 60, bufferAfterMin: 15, intervalMin: 30 } })).slice(0, 2)).toEqual(['09:00', '09:30'])
  })
})

describe('several ranges in one day', () => {
  const day = (rules: EventRules, ...ranges: [string, string][]) => input({ rules, weeklyHours: ranges.map(([start, end]) => ({ weekday: 1, start, end })) })
  const hour: EventRules = { durationMin: 60 }
  it('each range starts its own row of times, in any order', () => {
    expect(freeTimes(day(hour, ['17:00', '19:00'], ['09:00', '11:00']))).toEqual(['09:00', '10:00', '17:00', '18:00'])
  })
  it('ranges that touch or overlap become one', () => {
    expect(freeTimes(day({ durationMin: 90 }, ['09:00', '10:00'], ['10:00', '12:00']))).toEqual(['09:00', '10:30'])
    expect(freeTimes(day(hour, ['09:00', '11:00'], ['10:30', '13:00']))).toEqual(['09:00', '10:00', '11:00', '12:00'])
    expect(freeTimes(day(hour, ['09:00', '13:00'], ['10:00', '11:00']))).toEqual(['09:00', '10:00', '11:00', '12:00'])
  })
  it('a meeting never crosses a gap', () => {
    expect(checkBookable(day(hour, ['09:00', '11:00'], ['11:30', '13:00']), at(MON, '10:30'))).toMatchObject({ ok: false })
  })
  it('the daily limit counts the whole day', () => {
    expect(freeTimes({ ...day({ durationMin: 60, dailyCap: 1 }, ['09:00', '11:00'], ['17:00', '19:00']), bookings: [range(MON, '09:00', '10:00')] })).toEqual([])
  })
  it('until midnight, with the next day starting at 00:00', () => {
    const i = day(hour, ['22:00', '24:00'], ['09:00', '10:00'])
    expect(freeTimes({ ...i, weeklyHours: [...i.weeklyHours, { weekday: 2, start: '00:00', end: '01:00' }] })).toEqual(['09:00', '22:00', '23:00'])
  })
})
