import type { WeeklyHours } from '@core/types.ts'

/** One-click weekly hours for the setup wizard and the hours page. */
export const PRESETS: { name: string; hours: WeeklyHours[] }[] = [
  { name: 'Weekdays 9–5', hours: [1, 2, 3, 4, 5].map((weekday) => ({ weekday, start: '09:00', end: '17:00' })) },
  { name: 'Weekday evenings', hours: [1, 2, 3, 4, 5].map((weekday) => ({ weekday, start: '18:00', end: '21:00' })) },
  { name: 'Every day 10–6', hours: [0, 1, 2, 3, 4, 5, 6].map((weekday) => ({ weekday, start: '10:00', end: '18:00' })) },
]

/** "09:30" as people write it here: "9:30 AM". */
export function clockLabel(t: string): string {
  const [h, m] = t.split(':').map(Number)
  return new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit', timeZone: 'UTC' }).format(new Date(Date.UTC(2000, 0, 1, h % 24, m)))
}

const WEEK = [1, 2, 3, 4, 5, 6, 0]
const SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
/** The week in one line: "Mon to Fri, 9:00 AM–5:00 PM". */
export function hoursLine(weekly: WeeklyHours[]): string {
  const same = new Map<string, number[]>() // the same hours -> places in WEEK
  WEEK.forEach((d, i) => {
    const day = weekly.filter((w) => w.weekday === d).sort((a, b) => a.start.localeCompare(b.start)).map((w) => `${clockLabel(w.start)}–${clockLabel(w.end)}`).join(' and ')
    if (day) same.set(day, [...(same.get(day) ?? []), i])
  })
  if (!same.size) return 'No hours set'
  if (same.size > 2) return `${[...same.values()].flat().length} days a week, different hours`
  const days = (at: number[]) => (at.length === 7 ? 'Every day' : at.length > 2 && at.at(-1)! - at[0] === at.length - 1 ? `${SHORT[WEEK[at[0]]]} to ${SHORT[WEEK[at.at(-1)!]]}` : at.map((i) => SHORT[WEEK[i]]).join(', '))
  return [...same].map(([hours, at]) => `${days(at)}, ${hours}`).join(' · ')
}
