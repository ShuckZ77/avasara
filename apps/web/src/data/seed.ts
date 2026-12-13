// Demo data for local mode: one sample host so the booking page works before any account exists.
import { addDays, zonedToUtc } from '@core/tz.ts'
import type { Availability, EventType, Profile } from '@core/model.ts'
import type { TimeRange } from '@core/types.ts'
import { PRIYA } from '@/lib/sample-host'

export const SEED_HOST_ID = 'demo-priya'

export function seedPriya(): { profile: Profile; eventTypes: EventType[]; availability: Availability } {
  const profile: Profile = { id: SEED_HOST_ID, handle: PRIYA.handle, name: PRIYA.name, headline: PRIYA.headline, timeZone: PRIYA.timeZone, place: PRIYA.place }
  const eventTypes: EventType[] = PRIYA.eventTypes.map((t) => ({
    id: `${SEED_HOST_ID}-${t.slug}`,
    hostId: SEED_HOST_ID,
    slug: t.slug,
    title: t.title,
    description: t.description,
    meeting: t.meeting,
    durationMin: t.durationMin,
    intervalMin: 30,
    minNoticeMin: 120,
    windowDays: 60,
    active: true,
  }))
  return { profile, eventTypes, availability: { hostId: SEED_HOST_ID, weekly: PRIYA.hours, overrides: [] } }
}

/** Stand-in for the sample host's Google Calendar (busy blocks that make the week look lived-in). */
export function seedBusy(timeZone: string, range: TimeRange): TimeRange[] {
  const busy: TimeRange[] = []
  const first = new Date(range.start.getTime() - 86_400_000).toISOString().slice(0, 10)
  const days = Math.ceil((range.end.getTime() - range.start.getTime()) / 86_400_000) + 3
  for (let i = 0; i < days; i++) {
    const d = addDays(first, i)
    const n = Number(d.slice(8, 10))
    const at = (t: string) => zonedToUtc(d, t, timeZone)
    if (n % 2) busy.push({ start: at('11:00'), end: at('12:00') })
    if (n % 3 === 0) busy.push({ start: at('15:30'), end: at('16:30') })
    if (n % 4 === 1) busy.push({ start: at('18:00'), end: at('19:00') })
  }
  return busy
}
