// What the Help and status page says. Live: the `health` function. Past problems: written here by hand.
import type { CloudConfig } from '@/data/config'

export const SUPPORT_EMAIL = 'iitbhu.rishish7@gmail.com'

export interface Problem { date: string; minutes: number | null; text: string }
/** Newest first. One honest sentence each. Never delete one. */
export const PROBLEMS: Problem[] = []
/** The day the outside check was switched on, such as '4 January 2027'. Null: nobody is told and nobody records problems,
 *  so the page shows no "Past problems" and never says "We have been told". */
export const OUTSIDE_CHECK_SINCE: string | null = null

export const pastProblems = (problems: Problem[], since: string | null): string[] =>
  !since ? [] : problems.length ? problems.map((p) => `${p.date}${p.minutes === null ? '' : `, ${p.minutes} minutes`}. ${p.text}`) : [`None recorded since ${since}.`]

export type Health = 'ok' | 'google' | 'down' | 'unknown' | 'offline'

/** Asks our server once. `calendars` in the answer is about single hosts, so it is not read here (_shared/health.ts). */
export async function checkHealth({ url, region }: CloudConfig): Promise<Health> {
  if (!navigator.onLine) return 'offline'
  try {
    const res = await fetch(`${url}/functions/v1/health${region ? `?forceFunctionRegion=${region}` : ''}`, { signal: AbortSignal.timeout(10_000) })
    const body = await res.json() as { ok?: boolean; googleSetup?: string }
    if (body.ok === false || res.status === 503) return 'down'
    return res.ok && body.ok ? (body.googleSetup === 'wrong' ? 'google' : 'ok') : 'unknown'
  } catch {
    return 'unknown'
  }
}
