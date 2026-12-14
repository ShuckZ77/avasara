import { describe, expect, it } from 'vitest'
import type { BookingRecord } from './booking-api.ts'
import { hostActions, type HostDeps } from './host-api.ts'

const ID = '11111111-2222-4333-8444-555555555555'
function setup(b: Partial<BookingRecord> | null, opts: { calendarDown?: boolean } = {}) {
  const calls: string[] = []
  const row = b ? ({ id: ID, host_id: 'host-1', status: 'confirmed', google_event_id: 'evt1', ...b } as BookingRecord) : null
  const deps: HostDeps = {
    userFromJwt: async (jwt) => (jwt === 'good' ? 'host-1' : null),
    bookingById: async () => row,
    cancelBooking: async (id) => { calls.push(`db cancel ${id}`); if (row) row.status = 'cancelled' },
    calendars: { forHost: async () => ({ busy: async () => [], create: async () => ({ id: '', meetUrl: null }), move: async () => {},
      cancel: async (id) => { if (opts.calendarDown) throw new Error('down'); calls.push(`google cancel ${id}`) } }) },
    log: (l) => calls.push(`log ${l.calendar}`),
  }
  return { deps, calls }
}
const code = async (p: Promise<unknown>) => { try { await p } catch (e) { return (e as { code?: string }).code } return 'ok' }

describe('host cancels a booking', () => {
  it('cancels in the database and removes the Google event (Google tells the guest)', async () => {
    const { deps, calls } = setup({})
    expect(await hostActions({ action: 'cancel', id: ID }, 'Bearer good', deps)).toEqual({ ok: true })
    expect(calls).toEqual([`db cancel ${ID}`, 'google cancel evt1'])
  })
  it("another host's booking looks missing; no session is refused; cancelling twice is fine", async () => {
    expect(await code(hostActions({ action: 'cancel', id: ID }, 'Bearer good', setup({ host_id: 'someone-else' }).deps))).toBe('AVA-2007')
    expect(await code(hostActions({ action: 'cancel', id: ID }, null, setup({}).deps))).toBe('AVA-1001')
    const { deps, calls } = setup({ status: 'cancelled' })
    expect(await hostActions({ action: 'cancel', id: ID }, 'Bearer good', deps)).toEqual({ ok: true })
    expect(calls).toEqual([])
  })
  it('Google down: the booking is still cancelled, the failure is logged', async () => {
    const { deps, calls } = setup({}, { calendarDown: true })
    await hostActions({ action: 'cancel', id: ID }, 'Bearer good', deps)
    expect(calls).toEqual([`db cancel ${ID}`, 'log cancel'])
  })
})
