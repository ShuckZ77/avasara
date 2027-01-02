import { toZoned } from '@core/tz.ts'
import type { MyData } from '@/data/store'
import { linkFor } from './links'

const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']

/** "Download my data": one file a person can read. Only what the host already sees in the app; the ids of our tables stay out. */
export function myDataFile({ host, bookings }: MyData, now = new Date()): string {
  const { name, handle, headline, place, timeZone } = host.profile
  const when = (start: Date, end: Date) => {
    const s = toZoned(start, timeZone)
    return `${DAYS[s.weekday]} ${s.date}, ${s.time} to ${toZoned(end, timeZone).time}`
  }
  return JSON.stringify({
    about: 'Your data in Avasara. It includes the names and contact details of people who booked you, so keep this file safe.',
    savedAt: now,
    profile: { name, linkName: handle, link: linkFor(handle), headline, place, timeZone },
    hours: {
      weekly: host.availability.weekly.map(({ weekday, ...times }) => ({ day: DAYS[weekday], ...times })),
      otherDays: host.availability.overrides, // no ranges: a day off
    },
    meetingTypes: host.eventTypes.map(({ id: _i, hostId: _h, hasAddress: _a, ...e }) => e),
    bookings: bookings.map(({ id: _i, ...b }) => ({ when: when(b.start, b.end), ...b })),
  }, null, 2)
}
