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
