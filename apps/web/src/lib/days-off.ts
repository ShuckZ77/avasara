import { addDays } from '@core/tz.ts'

/** Days off next to each other. */
export interface Run { from: string; to: string }

/** The most days off a host can save (data/rules.ts and the database). */
export const DAYS_OFF_MAX = 366

/** Every date from one to the other, both included. Stops one past the most that can be saved. */
export function daysBetween(from: string, to: string): string[] {
  const out: string[] = []
  for (let d = from; d <= to && out.length <= DAYS_OFF_MAX; d = addDays(d, 1)) out.push(d)
  return out
}

export function runsOf(days: string[]): Run[] {
  const runs: Run[] = []
  for (const d of [...days].sort()) {
    const last = runs.at(-1)
    if (last && d === addDays(last.to, 1)) last.to = d
    else runs.push({ from: d, to: d })
  }
  return runs
}

/** "4 to 9 Jan", or "Jan 4 to 9" where the month comes first. The year only when it is not `thisYear`. */
export function runLabel({ from, to }: Run, thisYear: string, month: 'short' | 'long' = 'short', locale?: string): string {
  const fmt = (o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat(locale, { ...o, timeZone: 'UTC' })
  const full = (d: string) => fmt({ day: 'numeric', month, ...(d.startsWith(thisYear) ? {} : { year: 'numeric' }) }).format(new Date(d))
  const day = (d: string) => String(Number(d.slice(8)))
  if (from === to) return full(from)
  if (from.slice(0, 7) === to.slice(0, 7)) {
    const dayFirst = fmt({ day: 'numeric', month }).formatToParts(new Date(from))[0].type === 'day'
    if (dayFirst) return `${day(from)} to ${full(to)}`
    if (from.startsWith(thisYear)) return `${full(from)} to ${day(to)}`
  }
  return `${full(from)} to ${full(to)}`
}
