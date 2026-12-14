import { useEffect, useState } from 'react'
import { CalendarCheck2, CalendarX2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { GoogleG } from '@/components/brand/GoogleG'
import { messageOf } from '@/data/errors'
import { getStore } from '@/data/store'
import type { CalendarStatus, SupabaseStore } from '@/data/supabase-store'
import { requestCalendarCode } from '@/lib/google-identity'

/** Home: connect the host's Google Calendar (busy times, events with Meet, invites). Cloud mode only. */
export function CalendarCard() {
  const store = getStore()
  const clientId = import.meta.env.VITE_GOOGLE_CLIENT_ID?.trim()
  const cloud = store.kind === 'supabase' && !!clientId
  const [status, setStatus] = useState<CalendarStatus | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    if (!cloud) return
    let alive = true
    ;(store as SupabaseStore).calendarStatus().then((s) => { if (alive) setStatus(s) }, (e) => { if (alive) setError(messageOf(e)) })
    return () => { alive = false }
  }, [cloud, store])

  async function connect() {
    setBusy(true); setError('')
    try {
      const code = await requestCalendarCode(clientId!)
      setStatus(await (store as SupabaseStore).connectCalendar(code))
    } catch (e) {
      const m = e instanceof Error ? e.message : ''
      if (m !== 'popup_closed') setError(m === 'popup_failed_to_open' ? 'Your browser blocked the Google window. Allow pop-ups for this site and try again.' : messageOf(e))
    } finally { setBusy(false) }
  }
  async function disconnect() {
    if (!window.confirm('Disconnect Google Calendar? New bookings will no longer check your calendar or add events.')) return
    setBusy(true); setError('')
    try { await (store as SupabaseStore).disconnectCalendar(); setStatus({ connected: false, healthy: false }) } catch (e) { setError(messageOf(e)) } finally { setBusy(false) }
  }

  if (!cloud) {
    return (
      <section aria-labelledby="h-cal" className="mt-6 rounded-2xl border border-line bg-surface p-5">
        <h2 id="h-cal" className="flex items-center gap-2 font-sans text-[16px] font-semibold"><CalendarCheck2 className="size-4 text-accent-ink" aria-hidden="true" />Google Calendar</h2>
        <p className="mt-2 text-sm text-muted-foreground">In the real app you connect Google Calendar here: your busy times stay hidden from guests, and every booking lands in your calendar with a Meet link.</p>
      </section>
    )
  }

  const needsReconnect = status?.connected && !status.healthy
  return (
    <section aria-labelledby="h-cal" className="mt-6 rounded-2xl border border-line bg-surface p-5">
      <h2 id="h-cal" className="flex items-center gap-2 font-sans text-[16px] font-semibold">
        {needsReconnect ? <CalendarX2 className="size-4 text-danger" aria-hidden="true" /> : <CalendarCheck2 className="size-4 text-accent-ink" aria-hidden="true" />}
        Google Calendar
      </h2>
      {status === null && !error ? (
        <div aria-busy="true" className="loading-in mt-3 h-10 rounded-xl bg-muted/60" />
      ) : status?.connected && status.healthy ? (
        <>
          <p className="mt-2 text-sm">Connected{status.email ? <> as <span className="font-medium">{status.email}</span></> : null}. Guests only see times you are free, and each booking is added to your calendar with a Meet link.</p>
          <Button variant="ghost" className="mt-3 -ml-3" onClick={disconnect} disabled={busy}>Disconnect</Button>
        </>
      ) : (
        <>
          <p className="mt-2 text-sm text-muted-foreground">
            {needsReconnect
              ? 'Google access was removed or expired. Reconnect so bookings check your calendar again.'
              : 'Connect so guests only see times you are free, and each booking lands in your calendar with a Meet link and an invite to the guest.'}
          </p>
          <p className="mt-2 text-[13px] text-muted-foreground">Avasara sees only when you are busy (never titles or details) and manages the events it creates.</p>
          <button type="button" onClick={connect} disabled={busy}
            className="mt-4 flex h-11 items-center gap-3 rounded-full border border-[#747775] bg-white px-5 text-[15px] font-medium text-[#1F1F1F] transition-[background-color,box-shadow] hover:bg-[#F8F8F8] hover:shadow-sm disabled:opacity-60 dark:border-[#8E918F] dark:bg-[#131314] dark:text-[#E3E3E3] dark:hover:bg-[#1E1F20]">
            <GoogleG className="size-5" />{busy ? 'Connecting…' : needsReconnect ? 'Reconnect Google Calendar' : 'Connect Google Calendar'}
          </button>
        </>
      )}
      {error && <p role="alert" className="mt-3 text-[14px] text-danger">{error}</p>}
    </section>
  )
}
