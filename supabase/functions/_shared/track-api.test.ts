import { describe, expect, it } from 'vitest'
import { noGuard } from './guard.ts'
import { track, type CleanEvent } from './track-api.ts'

function run(body: unknown) {
  const saved: CleanEvent[] = []
  return track(body, { guard: noGuard, save: async (_s, _w, e) => { saved.push(...e) } }).then(() => saved)
}
const base = { session: 'ab12cd34', width: 'phone' }

describe('track', () => {
  it('keeps known events and simple known properties; drops everything else', async () => {
    const saved = await run({ ...base, events: [
      { name: 'booking_page_opened', handle: 'anita', props: { host_known: true, src: 'whatsapp', email: 'a@b.io' } },
      { name: 'details_invalid', props: { fields: ['email', 'phone'] } },
      { name: 'time_picked', props: { part: 'call me on 98765 43210', days_ahead: 2 } },
      { name: 'stolen_data', props: { x: 1 } }, { name: 'constructor' }, null,
      { name: 'booking_page_opened', handle: '../admin', props: { src: 'Bad Tag!' } },
    ] })
    expect(saved).toEqual([
      { name: 'booking_page_opened', handle: 'anita', props: { host_known: true, src: 'whatsapp' } },
      { name: 'details_invalid', handle: null, props: { fields: ['email', 'phone'] } },
      { name: 'time_picked', handle: null, props: { days_ahead: 2 } },
      { name: 'booking_page_opened', handle: null, props: {} },
    ])
  })
  it('refuses odd batches', async () => {
    for (const b of [null, {}, { ...base, events: [] }, { ...base, session: '<script>', events: [{ name: 'demo_booked' }] }, { ...base, width: 'tv', events: [{ name: 'demo_booked' }] }, { ...base, events: Array(31).fill({ name: 'demo_booked' }) }]) {
      await expect(run(b)).rejects.toMatchObject({ code: 'AVA-2005' })
    }
  })
})
