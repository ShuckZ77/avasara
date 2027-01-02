import { beforeEach, describe, expect, it } from 'vitest'
import type { Question } from '@core/questions.ts'
import { LocalStore } from './local-store'
import { badEventType } from './rules'

// The same rules as the server's (booking-api.ts), for the sample page and local mode.
const START = new Date('2027-01-06T04:30:00Z') // Wed 10:00 IST
let now: Date
const at = (iso: string) => { now = new Date(iso) }
const guest = { name: 'Rahul', email: 'r@example.com' }
const level: Question = { id: 'aaaa', type: 'short', label: 'Which class?', required: true }

async function ready(more: object = {}) {
  const s = new LocalStore({ now: () => now })
  await s.signIn()
  const a = await s.completeSetup({
    name: 'Anita Rao', handle: 'anita', timeZone: 'Asia/Kolkata', firstEvent: { title: 'Tuition', durationMin: 30, meeting: 'Google Meet' },
    weekly: [1, 2, 3, 4, 5].map((weekday) => ({ weekday, start: '10:00', end: '13:00' })),
  })
  await s.saveEventType({ ...a.eventTypes[0], ...more })
  const me = localStorage.getItem('avasara-session')!
  return { s, asHost: () => localStorage.setItem('avasara-session', me), asGuest: () => localStorage.setItem('avasara-session', 'demo-priya') }
}
const book = (s: LocalStore, answers?: Record<string, string>) => s.createBooking({ handle: 'anita', eventSlug: 'tuition', start: START, guest: { ...guest, ...(answers ? { answers } : {}) } })

beforeEach(() => { localStorage.clear(); at('2027-01-04T02:30:00Z') })

describe('time limit for guests (local mode)', () => {
  it('a new meeting gives 24 hours; the receipt and the manage page say until when', async () => {
    const { s } = await ready()
    expect((await s.currentHost())!.eventTypes[0]).toMatchObject({ changeNoticeMin: 1440, questions: [] })
    const r = await book(s)
    expect(r.changeUntil).toEqual(new Date('2027-01-05T04:30:00Z'))
    expect((await s.getGuestBooking(r.id, r.cancelToken)).changeUntil).toEqual(r.changeUntil)
  })

  it('after the limit: no move and no cancel (AVA-3011), but "I can\'t come" cancels and is marked late', async () => {
    const { s, asGuest, asHost } = await ready()
    const r = await book(s)
    at('2027-01-05T04:30:01Z')
    asGuest()
    const later = new Date('2027-01-07T04:30:00Z')
    for (const change of [() => s.guestCancel(r.id, r.cancelToken), () => s.guestReschedule(r.id, r.cancelToken, later), () => s.cancelAttending(r.id), () => s.moveAttending(r.id, later)])
      await expect(change()).rejects.toMatchObject({ code: 'AVA-3011' })
    await s.guestCancel(r.id, r.cancelToken, true)
    expect((await s.getGuestBooking(r.id, r.cancelToken)).changeUntil).toBeUndefined()
    asHost()
    expect((await s.listMyBookings())[0]).toMatchObject({ status: 'cancelled', lateCancel: true })
  })

  it('in time, "I can\'t come" is an ordinary cancel; also from "I\'m attending" when late', async () => {
    const { s, asGuest } = await ready()
    const first = await book(s)
    await s.guestCancel(first.id, first.cancelToken, true)
    expect((await s.listMyBookings())[0]).toMatchObject({ status: 'cancelled', lateCancel: false })
    const r = await book(s)
    at('2027-01-06T04:00:00Z')
    asGuest()
    await s.cancelAttending(r.id, true)
    expect((await s.attendingBooking(r.id)).status).toBe('cancelled')
  })

  it('the host may move it at any time, and then the guest has until the start', async () => {
    const { s } = await ready()
    const r = await book(s)
    at('2027-01-06T04:00:00Z')
    await s.moveMyBooking(r.id, new Date('2027-01-06T06:30:00Z'))
    expect((await s.getGuestBooking(r.id, r.cancelToken)).changeUntil).toBeUndefined()
    await s.guestCancel(r.id, r.cancelToken)
  })

  it('a later change of the meeting leaves older bookings alone', async () => {
    const { s } = await ready({ changeNoticeMin: 0 })
    const r = await book(s)
    expect(r.changeUntil).toBeUndefined()
    await s.saveEventType({ ...(await s.currentHost())!.eventTypes[0], changeNoticeMin: 2880 })
    at('2027-01-06T04:00:00Z')
    await s.guestCancel(r.id, r.cancelToken)
  })
})

describe('own questions (local mode)', () => {
  it('a missing or outdated answer is AVA-3012; good ones reach the host and the guest', async () => {
    const { s } = await ready({ questions: [level] })
    expect((await s.getPublicHost('anita'))!.eventTypes[0].questions).toEqual([level])
    await expect(book(s)).rejects.toMatchObject({ code: 'AVA-3012' })
    await expect(book(s, { aaaa: '9', gone: 'x' })).rejects.toMatchObject({ code: 'AVA-3012' })
    const r = await book(s, { aaaa: ' 9 ' })
    const answers = [{ q: 'Which class?', a: '9' }]
    expect((await s.getGuestBooking(r.id, r.cancelToken)).answers).toEqual(answers)
    expect((await s.listMyBookings())[0].answers).toEqual(answers)
  })

  it('a save that names neither keeps both', async () => {
    const { s } = await ready({ questions: [level], changeNoticeMin: 60 })
    const { questions: _q, changeNoticeMin: _c, ...old } = (await s.currentHost())!.eventTypes[0]
    expect((await s.saveEventType(old)).eventTypes[0]).toMatchObject({ questions: [level], changeNoticeMin: 60 })
  })

  it('refuses a limit that is not on the list, a sixth question and a broken one', () => {
    const e = { title: 'T', durationMin: 30, meeting: 'Google Meet', active: true }
    expect(badEventType({ ...e, changeNoticeMin: 1440, questions: [level] })).toBe(false)
    expect(badEventType({ ...e, changeNoticeMin: 45 })).toBe(true)
    expect(badEventType({ ...e, questions: Array(6).fill(level) })).toBe(true)
    expect(badEventType({ ...e, questions: [{ ...level, label: ' ' }] })).toBe(true)
  })
})

describe('who came (local mode)', () => {
  it('only the host\'s own confirmed booking that has started; a move clears the mark', async () => {
    const { s, asGuest } = await ready()
    const r = await book(s)
    expect((await s.listMyBookings())[0].attended).toBeNull()
    await expect(s.markAttended(r.id, true)).rejects.toMatchObject({ code: 'AVA-2007' })
    at('2027-01-06T05:00:00Z')
    await s.markAttended(r.id, false)
    expect((await s.listMyBookings())[0].attended).toBe(false)
    await s.moveMyBooking(r.id, new Date('2027-01-07T04:30:00Z'))
    expect((await s.listMyBookings())[0].attended).toBeNull()
    asGuest()
    await expect(s.markAttended(r.id, true)).rejects.toMatchObject({ code: 'AVA-2007' })
  })
})
