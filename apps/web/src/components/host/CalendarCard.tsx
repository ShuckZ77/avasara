import { useEffect, useState } from 'react'
import { CalendarCheck2, CalendarX2, ExternalLink, Mail, Sheet } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { useConfirm } from '@/hooks/useConfirm'
import { Tip } from '@/components/ui/tip'
import { GoogleG } from '@/components/brand/GoogleG'
import { messageOf } from '@/data/errors'
import { getStore } from '@/data/store'
import type { CalendarStatus, MailStatus, SupabaseStore } from '@/data/supabase-store'
import { APP_CALENDAR_SCOPES, CALENDAR_SCOPES, MAIL_SCOPES, requestCalendarCode, SHEET_SCOPES } from '@/lib/google-identity'

const googleBtn = 'flex h-11 items-center gap-3 rounded-full border border-[#747775] bg-white px-5 text-[15px] font-medium text-[#1F1F1F] transition-[background-color,box-shadow] hover:bg-[#F8F8F8] hover:shadow-sm disabled:opacity-60 dark:border-[#8E918F] dark:bg-[#131314] dark:text-[#E3E3E3] dark:hover:bg-[#1E1F20]'

/** Home: the host's Google features. Calendar (busy times, events with Meet, invites) and the bookings sheet. */
export function CalendarCard() {
  const store = getStore()
  const clientId = import.meta.env.VITE_GOOGLE_CLIENT_ID?.trim()
  const cloud = store.kind === 'supabase' && !!clientId
  const [status, setStatus] = useState<CalendarStatus | null>(null)
  const [busy, setBusy] = useState<'' | 'calendar' | 'sheet' | 'off' | 'sync' | 'mail'>('')
  const [mail, setMail] = useState<MailStatus | null>(null)
  const [synced, setSynced] = useState(false)
  const [error, setError] = useState('')
  const [ask, question] = useConfirm()

  useEffect(() => {
    if (!cloud) return
    let alive = true
    ;(store as SupabaseStore).calendarStatus().then((s) => { if (alive) setStatus(s) }, (e) => { if (alive) setError(messageOf(e)) })
    // Before migration 0012 is run this answers "not set up", so the rest of the card still works.
    ;(store as SupabaseStore).mailStatus().then((m) => { if (alive) setMail(m) }, () => { if (alive) setMail({ connected: false, notify: false, healthy: false }) })
    return () => { alive = false }
  }, [cloud, store])

  async function connect(feature: 'calendar' | 'sheet') {
    setBusy(feature); setError('')
    try {
      const code = await requestCalendarCode(clientId!, feature === 'calendar' ? (own ? APP_CALENDAR_SCOPES : CALENDAR_SCOPES) : SHEET_SCOPES)
      setStatus(await (store as SupabaseStore).connectCalendar(code, [feature]))
    } catch (e) {
      const m = e instanceof Error ? e.message : ''
      if (m !== 'popup_closed') setError(m === 'popup_failed_to_open' ? 'Your browser blocked the Google window. Allow pop-ups for this site and try again.' : messageOf(e))
    } finally { setBusy('') }
  }
  /** Booking emails: a Google window only the first time (or to repair); after that, on and off are instant. */
  async function mailSwitch(on: boolean) {
    setBusy('mail'); setError('')
    try {
      const s = store as SupabaseStore
      if (on && (!mail?.connected || !mail.healthy)) setMail(await s.connectMail(await requestCalendarCode(clientId!, MAIL_SCOPES, false)))
      else setMail(await s.setMailNotify(on))
    } catch (e) {
      const m = e instanceof Error ? e.message : ''
      if (m !== 'popup_closed') setError(m === 'popup_failed_to_open' ? 'Your browser blocked the Google window. Allow pop-ups for this site and try again.' : messageOf(e))
    } finally { setBusy('') }
  }
  async function run(kind: 'off', f: () => Promise<void>, next: CalendarStatus) {
    setBusy(kind); setError('')
    try { await f(); setStatus(next) } catch (e) { setError(messageOf(e)) } finally { setBusy('') }
  }

  if (!cloud) {
    return (
      <section aria-labelledby="h-cal" className="mt-6 rounded-2xl border border-line bg-surface p-5">
        <h2 id="h-cal" className="flex items-center gap-2 font-sans text-[16px] font-semibold"><CalendarCheck2 className="size-4 text-accent-ink" aria-hidden="true" />Google</h2>
        <p className="mt-2 text-sm text-muted-foreground">In the real app you connect Google here: your busy times stay hidden from guests, each booking lands in your calendar with a Meet link, and a bookings sheet in your Drive stays up to date.</p>
      </section>
    )
  }

  const own = status?.mode === 'avasara'
  const needsReconnect = !!status?.connected && (!status.healthy || (own && !status.calendar))
  const calendarOn = !!status?.connected && status.healthy && status.calendar
  const sheetOn = !!status?.connected && status.healthy && !!status.sheetId
  return (
    <section aria-labelledby="h-cal" className="mt-6 rounded-2xl border border-line bg-surface p-5">
      <h2 id="h-cal" className="flex items-center gap-2 font-sans text-[16px] font-semibold">
        {needsReconnect ? <CalendarX2 className="size-4 text-danger" aria-hidden="true" /> : <CalendarCheck2 className="size-4 text-accent-ink" aria-hidden="true" />}
        Google{status?.email ? <span className="truncate text-[13px] font-normal text-muted-foreground">· {status.email}</span> : null}
      </h2>
      {status === null && !error ? (
        <div aria-busy="true" className="loading-in mt-3 h-24 rounded-xl bg-muted/60" />
      ) : (
        <div className="mt-3 grid gap-4">
          {needsReconnect && (status!.healthy
            ? <p className="text-sm text-accent-ink">Avasara now keeps your bookings in a calendar of its own. Reconnect once to allow it; nothing else in your Google account is touched.</p>
            : <p className="text-sm text-danger">Google access was removed or expired. Reconnect so bookings check your calendar again: 48 hours after it broke, booking pauses until you do.</p>)}

          <div>
            <p className="text-[14px] font-medium">Calendar</p>
            {calendarOn ? (
              <p className="mt-1 text-sm text-muted-foreground">{own
                ? 'On. Guests only see times you are free. Each booking goes into your "Avasara" calendar, shown beside your main one in Google Calendar, with a Meet link, and Google emails you an invitation for it.'
                : 'On. Guests only see times you are free, and each booking is added to your calendar with a Meet link.'}</p>
            ) : (
              <>
                <p className="mt-1 text-sm text-muted-foreground">{own
                  ? 'Guests only see times you are free. Avasara makes a calendar of its own, called "Avasara", in your Google account and puts each booking there with a Meet link. It sees only when you are busy and can change only its own calendar.'
                  : 'Guests only see times you are free; each booking lands in your calendar with a Meet link and an invite to the guest. Avasara sees only when you are busy, never titles or details.'}</p>
                <p className="mt-2 text-sm"><span className="font-medium">Until you connect, guests get no calendar invite.</span> <span className="text-muted-foreground">New bookings still show here under Upcoming.</span></p>
                <button type="button" onClick={() => connect('calendar')} disabled={!!busy} className={`mt-3 ${googleBtn}`}>
                  <GoogleG className="size-5" />{busy === 'calendar' ? 'Connecting…' : needsReconnect ? 'Reconnect Google Calendar' : 'Connect Google Calendar'}
                </button>
              </>
            )}
          </div>

          <div className="border-t border-line pt-4">
            <p className="flex items-center gap-2 text-[14px] font-medium"><Sheet className="size-4 text-accent-ink" aria-hidden="true" />Bookings sheet</p>
            {sheetOn ? (
              <>
                <p className="mt-1 text-sm text-muted-foreground">On. "Avasara bookings" in your Drive gets a row per booking, updated when guests move or cancel and when you write a note. You can add your own columns to the right.</p>
                <div className="mt-1 flex flex-wrap gap-x-4">
                  <a href={`https://docs.google.com/spreadsheets/d/${status!.sheetId}`} target="_blank" rel="noopener noreferrer" className="tap inline-flex items-center gap-1.5 text-[14px] font-medium">
                    <ExternalLink className="size-4" aria-hidden="true" />Open sheet
                  </a>
                  <Tip text="It updates by itself. Use this if a row looks old."><button type="button" disabled={!!busy} className="tap text-[14px] font-medium text-accent-ink"
                    onClick={async () => {
                      setBusy('sync'); setError(''); setSynced(false)
                      try { const id = await (store as SupabaseStore).sheetSync(); setStatus({ ...status!, sheetId: id }); setSynced(true) } catch (e) { setError(messageOf(e)) } finally { setBusy('') }
                    }}>{busy === 'sync' ? 'Updating…' : 'Update now'}</button></Tip>
                  <span role="status" className="text-[14px] text-success">{synced ? 'Up to date' : ''}</span>
                  <Tip text="New bookings won't be added. The sheet stays in your Drive."><button type="button" disabled={!!busy} className="tap text-[14px] font-medium text-muted-foreground hover:text-ink"
                    onClick={() => void run('off', () => (store as SupabaseStore).sheetOff(), { ...status!, sheetId: undefined })}>Stop updating</button></Tip>
                </div>
              </>
            ) : (
              <>
                <p className="mt-1 text-sm text-muted-foreground">A copy of your bookings in a Google Sheet in your own Drive, kept up to date. Avasara can only open files it creates.</p>
                <button type="button" onClick={() => connect('sheet')} disabled={!!busy} className={`mt-3 ${googleBtn}`}>
                  <GoogleG className="size-5" />{busy === 'sheet' ? 'Creating your sheet…' : 'Turn on bookings sheet'}
                </button>
              </>
            )}
          </div>

          <div className="border-t border-line pt-4">
            <p className="flex items-center gap-2 text-[14px] font-medium"><Mail className="size-4 text-accent-ink" aria-hidden="true" />Booking emails</p>
            {mail === null ? (
              <div aria-busy="true" className="loading-in mt-2 h-10 rounded-xl bg-muted/60" />
            ) : mail.connected && !mail.healthy ? (
              <>
                <p className="mt-1 text-sm text-danger">Google stopped Avasara sending your booking emails (access removed, or your password changed). Turn them on again.</p>
                <button type="button" onClick={() => mailSwitch(true)} disabled={!!busy} className={`mt-3 ${googleBtn}`}><GoogleG className="size-5" />{busy === 'mail' ? 'Turning on…' : 'Turn on booking emails'}</button>
              </>
            ) : mail.connected && mail.notify ? (
              <>
                <p className="mt-1 text-sm text-muted-foreground">On. When someone books, moves or cancels, you get an email{mail.email ? <> at <span className="font-medium text-ink">{mail.email}</span></> : null}, sent from your own Gmail to yourself.</p>
                <Tip text="Pauses them. Turning them on again is instant."><button type="button" disabled={!!busy} onClick={() => mailSwitch(false)} className="tap mt-1 text-[14px] font-medium text-muted-foreground hover:text-ink">{busy === 'mail' ? 'Turning off…' : 'Turn off'}</button></Tip>
              </>
            ) : (
              <>
                <p className="mt-1 text-sm text-muted-foreground">An email to you each time someone books, moves or cancels, with their details and the Meet link. Sent from your own Gmail to yourself: Avasara can only send, never read your mail.</p>
                {mail.connected
                  ? <Button variant="outline" className="mt-3" disabled={!!busy} onClick={() => mailSwitch(true)}>{busy === 'mail' ? 'Turning on…' : 'Turn on booking emails'}</Button>
                  : <button type="button" onClick={() => mailSwitch(true)} disabled={!!busy} className={`mt-3 ${googleBtn}`}><GoogleG className="size-5" />{busy === 'mail' ? 'Turning on…' : 'Turn on booking emails'}</button>}
              </>
            )}
          </div>

          {/* For the whole connection, so it shows whichever feature is on (the privacy policy promises it). */}
          {status?.connected && (
            <div className="border-t border-line pt-2">
              <Button variant="ghost" className="-ml-3" disabled={!!busy} onClick={async () => {
                if (await ask({ title: 'Disconnect Google?', body: 'New bookings will stop checking your calendar, adding events, sending invites, updating your sheet and emailing you. Events already there stay.', yes: 'Disconnect', no: 'Stay connected', danger: true }))
                  void run('off', async () => { await (store as SupabaseStore).disconnectCalendar(); setMail({ connected: false, notify: false, healthy: false }) }, { connected: false, healthy: false, calendar: false })
              }}>Disconnect Google</Button>
            </div>
          )}
        </div>
      )}
      {error && <p role="alert" className="mt-3 text-[14px] text-danger">{error}</p>}
      {question}
    </section>
  )
}
