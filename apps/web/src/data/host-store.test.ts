import { beforeEach, describe, expect, it } from 'vitest'
import { handleProblem } from '@core/model.ts'
import { LocalStore } from './local-store'

const NOW = new Date('2027-01-04T02:30:00Z') // Mon 08:00 IST
const store = () => new LocalStore({ now: () => NOW })
const setup = {
  name: 'Anita Rao',
  handle: 'anita',
  timeZone: 'Asia/Kolkata',
  weekly: [1, 2, 3, 4, 5].map((weekday) => ({ weekday, start: '10:00', end: '13:00' })),
  firstEvent: { title: 'Maths tuition', durationMin: 45, meeting: 'Google Meet' },
}

beforeEach(() => localStorage.clear())

describe('link-name rules', () => {
  it('accepts simple names and explains bad ones', () => {
    expect(handleProblem('anita-rao')).toBeNull()
    expect(handleProblem('ab')).toMatch(/at least 3/)
    expect(handleProblem('Anita')).toMatch(/small letters/)
    expect(handleProblem('-anita')).toMatch(/small letters/)
    expect(handleProblem('admin')).toMatch(/reserved/)
  })
})

describe('host sign-in and setup (local mode)', () => {
  it('signing in creates one host per browser; signing out ends the session', async () => {
    const s = store()
    expect(await s.currentHost()).toBeNull()
    const a = await s.signIn()
    expect(a.setupComplete).toBe(false)
    expect((await s.signIn()).profile.id).toBe(a.profile.id)
    await s.signOut()
    expect(await s.currentHost()).toBeNull()
  })

  it('setup makes a working public booking page', async () => {
    const s = store()
    await s.signIn()
    const done = await s.completeSetup(setup)
    expect(done.setupComplete).toBe(true)
    expect(done.eventTypes[0]).toMatchObject({ slug: 'maths-tuition', durationMin: 45 })

    const pub = await s.getPublicHost('anita')
    expect(pub?.profile.name).toBe('Anita Rao')
    const slots = await s.getFreeSlots({ handle: 'anita', eventSlug: 'maths-tuition', from: new Date('2027-01-03T18:30:00Z'), to: new Date('2027-01-04T18:30:00Z') })
    expect(slots.length).toBeGreaterThan(0)
  })

  it('link names must be valid and free', async () => {
    const s = store()
    await s.signIn()
    expect(await s.isHandleAvailable('priya')).toBe(false) // the sample host
    expect(await s.isHandleAvailable('admin')).toBe(false)
    expect(await s.isHandleAvailable('anita')).toBe(true)
    await expect(s.completeSetup({ ...setup, handle: 'priya' })).rejects.toMatchObject({ code: 'AVA-2004' })
    await expect(s.completeSetup({ ...setup, handle: 'x' })).rejects.toMatchObject({ code: 'AVA-2005' })
    await expect(s.completeSetup({ ...setup, weekly: [{ weekday: 1, start: '13:00', end: '10:00' }] })).rejects.toMatchObject({ code: 'AVA-2005' })
  })

  it('setup without signing in is refused', async () => {
    await expect(store().completeSetup(setup)).rejects.toMatchObject({ code: 'AVA-1001' })
  })
})

describe('host editing (local mode)', () => {
  async function ready() {
    const s = store()
    await s.signIn()
    await s.completeSetup(setup)
    return s
  }
  const meeting = { title: 'Exam prep', durationMin: 60, meeting: 'Google Meet', active: true, minNoticeMin: 240, windowDays: 30, bufferAfterMin: 15 }

  it('adds, edits and pauses meeting types; at least one stays active', async () => {
    const s = await ready()
    let a = await s.saveEventType(meeting)
    const added = a.eventTypes.find((e) => e.title === 'Exam prep')!
    expect(added).toMatchObject({ slug: 'exam-prep', durationMin: 60, bufferAfterMin: 15, windowDays: 30 })

    a = await s.saveEventType({ ...added, title: 'Exam prep (90)', durationMin: 90 })
    expect(a.eventTypes.find((e) => e.id === added.id)).toMatchObject({ title: 'Exam prep (90)', slug: 'exam-prep', durationMin: 90 })

    const first = a.eventTypes.find((e) => e.slug === 'maths-tuition')!
    a = await s.saveEventType({ ...first, active: false }) // pause one: fine, another is active
    expect((await s.getPublicHost('anita'))!.eventTypes.map((e) => e.slug)).toEqual(['exam-prep'])
    await expect(s.saveEventType({ ...a.eventTypes.find((e) => e.id === added.id)!, active: false })).rejects.toMatchObject({ code: 'AVA-2006' })
    await expect(s.saveEventType({ ...meeting, durationMin: 2 })).rejects.toMatchObject({ code: 'AVA-2005' })
  })

  it('a meeting that lost its link can be paused, but not shown again without one', async () => {
    const s = await ready()
    const a = await s.completeSetup({ ...setup, firstEvent: { title: 'Zoom class', durationMin: 30, meeting: 'Zoom' } })
    const e = a.eventTypes.find((x) => x.title === 'Zoom class')!
    expect((await s.saveEventType({ ...e, active: false })).eventTypes.find((x) => x.id === e.id)!.active).toBe(false)
    await expect(s.saveEventType({ ...e, active: true })).rejects.toMatchObject({ code: 'AVA-2005' })
    await expect(s.saveEventType({ ...e, active: false, joinLink: 'http://x' })).rejects.toMatchObject({ code: 'AVA-2005' })
  })

  it('in person: the address is for the host and people who booked; the public page only says there is one', async () => {
    const s = await ready()
    const a = await s.saveEventType({ ...meeting, meeting: 'In person', address: ' 12 MG Road ', minNoticeMin: 0 })
    const e = a.eventTypes.find((x) => x.slug === 'exam-prep')!
    expect(e.address).toBe('12 MG Road')
    const pub = (await s.getPublicHost('anita'))!.eventTypes.find((x) => x.slug === 'exam-prep')!
    expect(pub).toMatchObject({ hasAddress: true })
    expect(JSON.stringify(pub)).not.toContain('MG Road')
    const [start] = await s.getFreeSlots({ handle: 'anita', eventSlug: 'exam-prep', from: new Date('2027-01-03T18:30:00Z'), to: new Date('2027-01-04T18:30:00Z') })
    const r = await s.createBooking({ handle: 'anita', eventSlug: 'exam-prep', start, guest: { name: 'Rahul', email: 'r@example.com' } })
    expect(r.address).toBe('12 MG Road')
    expect((await s.getGuestBooking(r.id, r.cancelToken)).address).toBe('12 MG Road')
    expect((await s.listMyBookings())[0].address).toBe('12 MG Road')
    await s.guestCancel(r.id, r.cancelToken)
    expect((await s.getGuestBooking(r.id, r.cancelToken)).address).toBeUndefined()
    await s.saveEventType({ ...e, meeting: 'Google Meet' })
    expect((await s.currentHost())!.eventTypes.find((x) => x.id === e.id)!.address).toBeUndefined()
    await expect(s.saveEventType({ ...e, address: 'x'.repeat(201) })).rejects.toMatchObject({ code: 'AVA-2005' })
  })

  it('deleting a meeting with bookings pauses it (history kept); without bookings removes it', async () => {
    const s = await ready()
    let a = await s.saveEventType(meeting)
    const prep = a.eventTypes.find((e) => e.slug === 'exam-prep')!
    a = await s.deleteEventType(prep.id)
    expect(a.eventTypes.some((e) => e.id === prep.id)).toBe(false)

    const tuition = a.eventTypes[0]
    const [slot] = await s.getFreeSlots({ handle: 'anita', eventSlug: tuition.slug, from: new Date('2027-01-03T18:30:00Z'), to: new Date('2027-01-04T18:30:00Z') })
    await s.createBooking({ handle: 'anita', eventSlug: tuition.slug, start: slot, guest: { name: 'Rahul', email: 'r@example.com' } })
    await s.saveEventType(meeting)
    a = await s.deleteEventType(tuition.id)
    expect(a.eventTypes.find((e) => e.id === tuition.id)?.active).toBe(false)
  })

  it('saves hours and days off; a day off has no free times', async () => {
    const s = await ready()
    let a = await s.saveHours([{ weekday: 1, start: '15:00', end: '17:00' }])
    expect(a.availability.weekly).toEqual([{ weekday: 1, start: '15:00', end: '17:00' }])
    const day = { from: new Date('2027-01-03T18:30:00Z'), to: new Date('2027-01-04T18:30:00Z') }
    expect((await s.getFreeSlots({ handle: 'anita', eventSlug: 'maths-tuition', ...day })).length).toBeGreaterThan(0)
    a = await s.setDaysOff(['2027-01-04'])
    expect(a.availability.overrides).toEqual([{ date: '2027-01-04', ranges: [] }])
    expect(await s.getFreeSlots({ handle: 'anita', eventSlug: 'maths-tuition', ...day })).toEqual([])
    await expect(s.saveHours([])).rejects.toMatchObject({ code: 'AVA-2005' })
  })

  it('profile edits, including a new link name (old one stops working)', async () => {
    const s = await ready()
    const a = await s.saveProfile({ name: 'Anita R.', headline: 'Maths tutor', place: 'Pune', timeZone: 'Asia/Kolkata', handle: 'anita-maths' })
    expect(a.profile).toMatchObject({ name: 'Anita R.', headline: 'Maths tutor', handle: 'anita-maths' })
    expect(await s.getPublicHost('anita')).toBeNull()
    expect((await s.getPublicHost('anita-maths'))?.profile.place).toBe('Pune')
    await expect(s.saveProfile({ ...a.profile, handle: 'priya' })).rejects.toMatchObject({ code: 'AVA-2004' })
  })

  it('editing needs a signed-in host', async () => {
    await expect(store().saveHours([{ weekday: 1, start: '09:00', end: '10:00' }])).rejects.toMatchObject({ code: 'AVA-1001' })
  })
})

describe('host bookings (local mode)', () => {
  it('lists the host\'s own bookings; cancelling frees the time; other hosts\' bookings are not visible', async () => {
    const s = store()
    await s.signIn()
    await s.completeSetup(setup)
    const day = { from: new Date('2027-01-03T18:30:00Z'), to: new Date('2027-01-04T18:30:00Z') }
    const [slot] = await s.getFreeSlots({ handle: 'anita', eventSlug: 'maths-tuition', ...day })
    await s.createBooking({ handle: 'anita', eventSlug: 'maths-tuition', start: slot, guest: { name: 'Rahul Verma', email: 'rahul@example.com', phone: '+91 98765 43210', notes: 'Algebra' } })
    // A booking for the sample host (someone else) must not appear.
    const [p] = await s.getFreeSlots({ handle: 'priya', eventSlug: 'intro', ...day })
    await s.createBooking({ handle: 'priya', eventSlug: 'intro', start: p, guest: { name: 'Asha', email: 'asha@example.com' } })

    const list = await s.listMyBookings()
    expect(list).toHaveLength(1)
    expect(list[0]).toMatchObject({ eventTitle: 'Maths tuition', guestName: 'Rahul Verma', guestPhone: '+91 98765 43210', notes: 'Algebra', status: 'confirmed' })

    await s.cancelBooking(list[0].id)
    expect((await s.listMyBookings())[0].status).toBe('cancelled')
    expect(await s.getFreeSlots({ handle: 'anita', eventSlug: 'maths-tuition', ...day })).toContainEqual(slot)
    await expect(s.cancelBooking('nope')).rejects.toMatchObject({ code: 'AVA-2007' })
  })
})

describe('my data and my account (local mode)', () => {
  it('deletes only this host, signs out, and frees nothing of others', async () => {
    const s = store()
    await s.signIn()
    await s.completeSetup(setup)
    const day = { from: new Date('2027-01-03T18:30:00Z'), to: new Date('2027-01-04T18:30:00Z') }
    const [slot] = await s.getFreeSlots({ handle: 'anita', eventSlug: 'maths-tuition', ...day })
    await s.createBooking({ handle: 'anita', eventSlug: 'maths-tuition', start: slot, guest: { name: 'Rahul', email: 'r@example.com' } })
    const [p] = await s.getFreeSlots({ handle: 'priya', eventSlug: 'intro', ...day })
    await s.createBooking({ handle: 'priya', eventSlug: 'intro', start: p, guest: { name: 'Anita', email: 'a@example.com' } })
    expect((await s.exportMyData()).bookings.map((b) => b.guestName)).toEqual(['Rahul'])

    await expect(s.deleteMyAccount('anita')).rejects.toMatchObject({ code: 'AVA-2008' }) // the meeting is not over
    await s.cancelBooking((await s.listMyBookings())[0].id)
    await expect(s.deleteMyAccount('priya')).rejects.toMatchObject({ code: 'AVA-2005' })
    await s.deleteMyAccount('anita')
    expect(await s.currentHost()).toBeNull()
    const t = await s.dump()
    expect([t.profiles, t.event_types, t.availability_weekly, t.bookings].map((rows) => new Set(rows.map((r) => 'host_id' in r ? r.host_id : r.id)).size)).toEqual([1, 1, 1, 1]) // only the sample host
    expect(t.bookings).toHaveLength(1)
    await expect(s.deleteMyAccount('anita')).rejects.toMatchObject({ code: 'AVA-1001' })
  })
})
