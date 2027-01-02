import { useCallback, useEffect, useState } from 'react'
import { messageOf } from '@/data/errors'
import { getStore } from '@/data/store'
import type { CalendarStatus, SupabaseStore } from '@/data/supabase-store'
import { requestCalendarCode, scopesFor } from '@/lib/google-identity'

/** Set in cloud builds with a Google client ID; without it there is nothing to connect. */
export const googleClientId = () => (getStore().kind === 'supabase' ? import.meta.env.VITE_GOOGLE_CLIENT_ID?.trim() || undefined : undefined)

/** Google's window, then our server. `on`: what the host will have on after this, never old permissions bundled in (they bring Google's warning). */
export async function connectGoogle(feature: 'calendar' | 'sheet', on = { calendar: true, sheet: false }): Promise<CalendarStatus> {
  const code = await requestCalendarCode(googleClientId()!, scopesFor(on))
  return (getStore() as SupabaseStore).connectCalendar(code, [feature])
}

/** What to tell the host when it didn't work; nothing when they closed the window themselves. */
export function connectProblem(e: unknown): string {
  const m = e instanceof Error ? e.message : ''
  return m === 'popup_closed' ? '' : m === 'popup_failed_to_open' ? 'Your browser blocked the Google window. Allow pop-ups for this site and try again.' : messageOf(e)
}

let last: { who: string; status: CalendarStatus } | undefined

/** The host's Google connection, asked once for My Home: the Next step and the Google card share it. */
export function useGoogle(who?: string) {
  const [cloud] = useState(() => !!googleClientId())
  // Coming back to My Home: show what we knew while asking again, so nothing jumps.
  const [status, setKnown] = useState<CalendarStatus | null>(() => (who && last?.who === who ? last.status : null))
  const [failed, setFailed] = useState('')
  const [tries, setTries] = useState(0)
  const setStatus = useCallback((s: CalendarStatus) => { setFailed(''); setKnown(s) }, [])
  const [busy, setBusy] = useState<'' | 'calendar' | 'sheet'>('')
  useEffect(() => {
    if (!cloud) return
    let alive = true
    ;(getStore() as SupabaseStore).calendarStatus().then((s) => { if (alive) setStatus(s) }, (e) => { if (alive) setFailed(messageOf(e)) })
    return () => { alive = false }
  }, [cloud, tries, setStatus])
  useEffect(() => { if (who && status) last = { who, status } }, [who, status])

  const needsReconnect = !!status?.connected && (!status.healthy || (status.mode === 'avasara' && !status.calendar))
  /** '' when it worked or the host closed Google's window, otherwise what to tell them. */
  async function connect(feature: 'calendar' | 'sheet'): Promise<string> {
    setBusy(feature); setFailed('')
    try {
      const s = await connectGoogle(feature, { calendar: feature === 'calendar' || !!status?.calendar || needsReconnect, sheet: feature === 'sheet' || !!status?.sheetId })
      setStatus({ ...s, mode: status?.mode })
      // How many other calendars are checked: the database forgets them when the account changes (0017), so ask it.
      if (status?.busyCalendars !== undefined) await (getStore() as SupabaseStore).calendarStatus().then(setStatus, () => {})
      return ''
    } catch (e) { return connectProblem(e) } finally { setBusy('') }
  }
  const setBusyCalendars = useCallback((n: number) => setKnown((s) => (s?.connected ? { ...s, busyCalendars: n } : s)), [])
  return { cloud, status, setStatus, setBusyCalendars, failed, retry: () => { setFailed(''); setTries((n) => n + 1) }, busy, connect, needsReconnect }
}
export type Google = ReturnType<typeof useGoogle>
