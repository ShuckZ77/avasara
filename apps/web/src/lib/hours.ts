import type { WeeklyHours } from '@core/types.ts'

/** One-click weekly hours for the setup wizard and the hours page. */
export const PRESETS: { name: string; hours: WeeklyHours[] }[] = [
  { name: 'Weekdays 9–5', hours: [1, 2, 3, 4, 5].map((weekday) => ({ weekday, start: '09:00', end: '17:00' })) },
  { name: 'Weekday evenings', hours: [1, 2, 3, 4, 5].map((weekday) => ({ weekday, start: '18:00', end: '21:00' })) },
  { name: 'Every day 10–6', hours: [0, 1, 2, 3, 4, 5, 6].map((weekday) => ({ weekday, start: '10:00', end: '18:00' })) },
  { name: 'Mornings and evenings', hours: [1, 2, 3, 4, 5].flatMap((weekday) => [{ weekday, start: '09:00', end: '12:00' }, { weekday, start: '17:00', end: '20:00' }]) },
]

/** "09:30" as people write it here: "9:30 AM". */
export function clockLabel(t: string): string {
  const [h, m] = t.split(':').map(Number)
  return new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit', timeZone: 'UTC' }).format(new Date(Date.UTC(2000, 0, 1, h % 24, m)))
}

/** Monday first, then by start: how hours are saved and shown. */
export const sortHours = (weekly: WeeklyHours[]) =>
  [...weekly].sort((a, b) => ((a.weekday + 6) % 7) - ((b.weekday + 6) % 7) || a.start.localeCompare(b.start))

/** What is wrong with range `i` of one day, or ''. An overlap is told once, at the range that starts later. */
export function rangeProblem(day: WeeklyHours[], i: number): string {
  const r = day[i]
  if (!(r.end > r.start)) return 'End must be after start.'
  const first = day.find((o, j) => j !== i && o.end > o.start && o.start < r.end && r.start < o.end && (o.start < r.start || (o.start === r.start && j < i)))
  return first ? `These hours overlap. Start the second after ${first.end === '24:00' ? 'midnight' : clockLabel(first.end)}.` : ''
}

/** A second range for a day: an hour after the first, two hours long, cut at midnight. None from 10 PM. */
export function nextRange(first: WeeklyHours): WeeklyHours | null {
  const later = (h: number) => `${String(Number(first.end.slice(0, 2)) + h).padStart(2, '0')}${first.end.slice(2)}`
  return first.end >= '22:00' ? null : { weekday: first.weekday, start: later(1), end: later(3) > '24:00' ? '24:00' : later(3) }
}

const WEEK = [1, 2, 3, 4, 5, 6, 0]
const SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
const TWO_LINES = 62 // characters, on a 360 px phone
const short = (t: string) => (t === '24:00' ? 'midnight' : clockLabel(t).replace(/:00(?=\s*[ap]\.?m)/i, ''))
/** The week in one line: "Mon to Fri, 9 AM to 12 PM and 5 PM to 8 PM". Days that don't fit are counted: "and 2 more days". */
export function hoursLine(weekly: WeeklyHours[]): string {
  const same = new Map<string, number[]>() // the same hours -> places in WEEK
  WEEK.forEach((d, i) => {
    const day = weekly.filter((w) => w.weekday === d).sort((a, b) => a.start.localeCompare(b.start)).map((w) => `${short(w.start)} to ${short(w.end)}`).join(' and ')
    if (day) same.set(day, [...(same.get(day) ?? []), i])
  })
  if (!same.size) return 'No hours set'
  const days = (at: number[]) => (at.length === 7 ? 'Every day' : at.length > 2 && at.at(-1)! - at[0] === at.length - 1 ? `${SHORT[WEEK[at[0]]]} to ${SHORT[WEEK[at.at(-1)!]]}` : at.map((i) => SHORT[WEEK[i]]).join(', '))
  let line = '', left = [...same.values()].flat().length
  for (const [hours, at] of same) {
    const next = `${line && `${line} · `}${days(at)}, ${hours}`
    if (line && next.length + (left > at.length ? 16 : 0) > TWO_LINES) break
    line = next
    left -= at.length
  }
  return left ? `${line}, and ${left} more ${left === 1 ? 'day' : 'days'}` : line
}
