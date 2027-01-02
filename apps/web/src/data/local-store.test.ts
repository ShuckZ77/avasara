import { beforeEach, describe, expect, it } from 'vitest'
import { AvasaraError } from '@core/model.ts'
import { DB_KEY, LocalStore } from './local-store'

// Monday 4 Jan 2027, 08:00 in Kolkata. Priya (seed) works 09:30–13:00 and 14:30–19:30 IST, 2 h notice.
const NOW = new Date('2027-01-04T02:30:00Z')
const day = { from: new Date('2027-01-03T18:30:00Z'), to: new Date('2027-01-04T18:30:00Z') }
const guest = { name: 'Rahul Verma', email: 'rahul@example.com' }
const store = () => new LocalStore({ now: () => NOW })

beforeEach(() => localStorage.clear())

describe('LocalStore', () => {
  it('seeds the sample host on first use', async () => {
    const host = await store().getPublicHost('Priya')
    expect(host?.profile.name).toBe('Tony Stark')
    expect(host?.eventTypes.map((e) => e.slug)).toEqual(['intro', 'session'])
    expect(localStorage.getItem(DB_KEY)).toContain('demo-priya')
  })

  it('unknown links return null; unknown meeting types are AVA-2002', async () => {
    expect(await store().getPublicHost('nobody')).toBeNull()
    await expect(store().getFreeSlots({ handle: 'priya', eventSlug: 'nope', ...day })).rejects.toMatchObject({ code: 'AVA-2002' })
  })

  it('books a free time once; the same time again is refused with AVA-3001 (no double booking)', async () => {
    const s = store()
    const [first] = await s.getFreeSlots({ handle: 'priya', eventSlug: 'intro', ...day })
    const receipt = await s.createBooking({ handle: 'priya', eventSlug: 'intro', start: first, guest })
    expect(receipt.end.getTime() - receipt.start.getTime()).toBe(30 * 60_000)
    expect(receipt.cancelToken).toHaveLength(32)

    // A second guest (another tab, another store instance) tries the same time.
    const err = await new LocalStore({ now: () => NOW })
      .createBooking({ handle: 'priya', eventSlug: 'intro', start: first, guest: { name: 'Asha', email: 'asha@example.com' } })
      .catch((e) => e)
    expect(err).toBeInstanceOf(AvasaraError)
    expect(err).toMatchObject({ code: 'AVA-3001', message: 'Someone just took that time. Pick another.' })
    expect(await s.getFreeSlots({ handle: 'priya', eventSlug: 'intro', ...day })).not.toContainEqual(first)
  })

  it('refuses tampered times (off the grid or outside hours) with AVA-3005', async () => {
    const offGrid = new Date('2027-01-04T05:10:00Z') // 10:40 IST
    await expect(store().createBooking({ handle: 'priya', eventSlug: 'intro', start: offGrid, guest })).rejects.toMatchObject({ code: 'AVA-3005' })
    const night = new Date('2027-01-04T20:00:00Z')
    await expect(store().createBooking({ handle: 'priya', eventSlug: 'intro', start: night, guest })).rejects.toMatchObject({ code: 'AVA-3005' })
  })

  it('recovers from corrupted storage by re-seeding', async () => {
    localStorage.setItem(DB_KEY, '{not json')
    expect((await store().getPublicHost('priya'))?.profile.handle).toBe('priya')
  })

  it('imports bookings from the earlier demo page once', async () => {
    const taken = (await store().getFreeSlots({ handle: 'priya', eventSlug: 'intro', ...day }))[0]
    localStorage.clear()
    localStorage.setItem('avasara-demo-bookings-priya', JSON.stringify([{ start: taken.toISOString(), end: new Date(taken.getTime() + 1_800_000).toISOString() }]))
    const free = await store().getFreeSlots({ handle: 'priya', eventSlug: 'intro', ...day })
    expect(free).not.toContainEqual(taken)
    expect(localStorage.getItem('avasara-demo-bookings-priya')).toBeNull()
  })
})

describe('guest manage-booking link', () => {
  it('opens with the right token only; reschedules (re-checked) and cancels', async () => {
    const s = store()
    const slots = await s.getFreeSlots({ handle: 'priya', eventSlug: 'intro', ...day })
    const r = await s.createBooking({ handle: 'priya', eventSlug: 'intro', start: slots[0], guest })
    const other = await s.createBooking({ handle: 'priya', eventSlug: 'intro', start: slots[3], guest: { name: 'Asha', email: 'asha@example.com' } })

    const b = await s.getGuestBooking(r.id, r.cancelToken)
    expect(b).toMatchObject({ hostName: 'Tony Stark', eventTitle: 'Intro call', status: 'confirmed' })
    await expect(s.getGuestBooking(r.id, 'wrong-token')).rejects.toMatchObject({ code: 'AVA-3006' })
    await expect(s.getGuestBooking(r.id, other.cancelToken)).rejects.toMatchObject({ code: 'AVA-3006' }) // someone else's token

    // Moving onto another guest's time is refused; a free time works and frees the old one.
    await expect(s.guestReschedule(r.id, r.cancelToken, slots[3])).rejects.toMatchObject({ code: 'AVA-3001' })
    const moved = await s.guestReschedule(r.id, r.cancelToken, slots[6])
    expect(moved.start).toEqual(slots[6])
    const free = await s.getFreeSlots({ handle: 'priya', eventSlug: 'intro', ...day })
    expect(free).toContainEqual(slots[0])
    expect(free).not.toContainEqual(slots[6])

    await s.guestCancel(r.id, r.cancelToken)
    expect((await s.getGuestBooking(r.id, r.cancelToken)).status).toBe('cancelled')
    await expect(s.guestReschedule(r.id, r.cancelToken, slots[8])).rejects.toMatchObject({ code: 'AVA-3007' })
    await expect(s.guestCancel(r.id, 'nope')).rejects.toMatchObject({ code: 'AVA-3006' })
  })

  it('once the meeting has started, the guest can no longer move or cancel it; the host still can', async () => {
    let at = NOW
    const s = new LocalStore({ now: () => at })
    const host = await s.signIn()
    const r = await s.createBooking({ handle: 'priya', eventSlug: 'intro', start: (await s.getFreeSlots({ handle: 'priya', eventSlug: 'intro', ...day }))[0], guest })
    at = r.start
    const later = new Date('2027-01-05T04:30:00Z')
    for (const change of [
      () => s.guestCancel(r.id, r.cancelToken), () => s.guestReschedule(r.id, r.cancelToken, later),
      () => s.cancelAttending(r.id), () => s.moveAttending(r.id, later),
    ]) await expect(change()).rejects.toMatchObject({ code: 'AVA-3010' })
    expect(await s.getGuestBooking(r.id, r.cancelToken)).toMatchObject({ status: 'confirmed', start: r.start })
    expect(host.profile.id).not.toBe('demo-priya')
    localStorage.setItem('avasara-session', 'demo-priya')
    expect((await s.moveMyBooking(r.id, later)).start).toEqual(later)
  })
})
