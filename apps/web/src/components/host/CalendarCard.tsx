import { useEffect, useState, type CSSProperties, type ReactNode } from 'react'
import { CalendarCheck2, ChevronDown, ExternalLink, Info, Mail, RefreshCw, Sheet, ShieldCheck, TriangleAlert, Unplug } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { useConfirm } from '@/hooks/useConfirm'
import { Tip } from '@/components/ui/tip'
import { GoogleG } from '@/components/brand/GoogleG'
import { messageOf } from '@/data/errors'
import { getStore } from '@/data/store'
import type { CalendarStatus, MailStatus, SupabaseStore } from '@/data/supabase-store'
import { APP_CALENDAR_SCOPES, CALENDAR_SCOPES, MAIL_SCOPES, requestCalendarCode, SHEET_SCOPES } from '@/lib/google-identity'
import { cn } from '@/lib/utils'

/** Google's own button colours (brand exception, docs/design.md). */
const googleBtn = 'flex h-11 items-center whitespace-nowrap gap-3 rounded-full border border-[#747775] bg-white px-5 text-[15px] font-medium text-[#1F1F1F] transition-[background-color,box-shadow,transform] duration-200 hover:bg-[#F8F8F8] hover:shadow-sm active:scale-[0.98] disabled:opacity-60 dark:border-[#8E918F] dark:bg-[#131314] dark:text-[#E3E3E3] dark:hover:bg-[#1E1F20]'
/** Quiet secondary actions inside a row. */
const chip = 'tap inline-flex h-9 items-center gap-1.5 rounded-full border border-line px-3.5 text-[13.5px] font-medium text-ink no-underline transition-[border-color,background-color,transform] duration-200 hover:border-gold hover:bg-muted active:scale-[0.97] disabled:opacity-60'

type State = 'on' | 'off' | 'paused' | 'attention' | 'checking'
const PILL: Record<State, [string, string]> = {
  on: ['On', 'bg-success-tint text-success'],
  off: ['Off', 'bg-muted text-muted-foreground'],
  paused: ['Paused', 'bg-warning-tint text-warning'],
  attention: ['Needs you', 'bg-danger-tint text-danger'],
  checking: ['Checking', 'bg-muted text-muted-foreground'],
}
const TILE: Record<State, string> = {
  on: 'bg-success-tint text-success',
  off: 'bg-action-tint text-accent-ink',
  paused: 'bg-warning-tint text-warning',
  attention: 'bg-danger-tint text-danger',
  checking: 'bg-muted text-muted-foreground',
}

/** Home: the host's Google features as three rows (calendar, bookings sheet, booking emails), each with its state
 *  at a glance and one clear action. */
export function CalendarCard() {
  const store = getStore()
  const clientId = import.meta.env.VITE_GOOGLE_CLIENT_ID?.trim()
  const cloud = store.kind === 'supabase' && !!clientId
  const [status, setStatus] = useState<CalendarStatus | null>(null)
  const [busy, setBusy] = useState<'' | 'calendar' | 'sheet' | 'off' | 'sync' | 'mail'>('')
  const [mail, setMail] = useState<MailStatus | null>(null)
  const [synced, setSynced] = useState(false)
  const [privacy, setPrivacy] = useState(false)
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
      <section aria-labelledby="h-cal" className="overflow-hidden rounded-2xl border border-line bg-surface">
        <Header email={null} />
        <p className="border-t border-line px-5 py-4 text-sm text-muted-foreground">In the real app you connect Google here: your busy times stay hidden from guests, each booking lands in your calendar with a Meet link, and a bookings sheet in your Drive stays up to date.</p>
      </section>
    )
  }

  const own = status?.mode === 'avasara'
  const needsReconnect = !!status?.connected && (!status.healthy || (own && !status.calendar))
  const calendarOn = !!status?.connected && status.healthy && status.calendar
  const sheetOn = !!status?.connected && status.healthy && !!status.sheetId
  const mailBroken = !!mail?.connected && !mail.healthy
  const mailOn = !!mail?.connected && mail.healthy && mail.notify
  const mailState: State = mail === null ? 'checking' : mailBroken ? 'attention' : mailOn ? 'on' : mail.connected ? 'paused' : 'off'
  const count = [calendarOn, sheetOn, mailOn].filter(Boolean).length

  return (
    <section aria-labelledby="h-cal" className="overflow-hidden rounded-2xl border border-line bg-surface">
      <Header email={status?.email ?? null} count={status ? count : undefined} />

      {status === null && !error ? (
        <div aria-busy="true" className="loading-in grid gap-3 border-t border-line p-5">
          {[0, 1, 2].map((i) => <div key={i} className="h-14 rounded-xl bg-muted/70" />)}
        </div>
      ) : (
        <>
          {needsReconnect && (
            <div role="status" className={cn('swap mx-4 mb-4 flex gap-2.5 rounded-xl px-3.5 py-3 text-[14px] sm:mx-5', status!.healthy ? 'bg-action-tint text-accent-ink' : 'bg-danger-tint text-danger')}>
              {status!.healthy ? <RefreshCw className="mt-0.5 size-4 shrink-0" aria-hidden="true" /> : <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />}
              <p>{status!.healthy
                ? 'Avasara now keeps your bookings in a calendar of its own. Reconnect once to allow it; nothing else in your Google account is touched.'
                : 'Google access was removed or expired. Reconnect so bookings check your calendar again: 48 hours after it broke, booking pauses until you do.'}</p>
            </div>
          )}

          <ul className="divide-y divide-line border-t border-line">
            <Row order={0} Icon={CalendarCheck2} title="Calendar" state={needsReconnect ? 'attention' : calendarOn ? 'on' : 'off'}>
              {calendarOn ? (
                <p className="text-muted-foreground">{own
                  ? 'Guests only see times you are free. Each booking goes into your "Avasara" calendar, shown beside your main one in Google Calendar, with a Meet link.'
                  : 'Guests only see times you are free, and each booking is added to your calendar with a Meet link. Google emails you a reminder an hour before.'}</p>
              ) : null}
              {calendarOn && own && (
                <p className="mt-1.5 flex gap-1.5 text-[13px] text-muted-foreground"><Info className="mt-0.5 size-3.5 shrink-0 text-gold-ink" aria-hidden="true" />
                  <span>Each booking also shows on your main calendar, as your invitation, and Google emails you a reminder an hour before. One meeting, two views; untick "Avasara" in Google Calendar to see it once.</span></p>
              )}
              {calendarOn ? null : (
                <>
                  <p className="text-muted-foreground">{own
                    ? 'Guests only see times you are free. Avasara makes a calendar of its own, called "Avasara", in your Google account and puts each booking there with a Meet link. It sees only when you are busy and can change only its own calendar.'
                    : 'Guests only see times you are free; each booking lands in your calendar with a Meet link and an invite to the guest. Avasara sees only when you are busy, never titles or details.'}</p>
                  <p className="mt-2"><span className="font-medium">Until you connect, guests get no calendar invite.</span> <span className="text-muted-foreground">New bookings still show here under Upcoming.</span></p>
                  <button type="button" onClick={() => connect('calendar')} disabled={!!busy} className={cn('mt-3', googleBtn)}>
                    <GoogleG className="size-5" />{busy === 'calendar' ? 'Connecting…' : needsReconnect ? 'Reconnect Google Calendar' : 'Connect Google Calendar'}
                  </button>
                </>
              )}
            </Row>

            <Row order={1} Icon={Sheet} title="Bookings sheet" state={sheetOn ? 'on' : 'off'}>
              {sheetOn ? (
                <>
                  <p className="text-muted-foreground">"Avasara bookings" in your Drive gets a row per booking, updated when guests move or cancel and when you write a note. You can add your own columns to the right.</p>
                  <div className="mt-3 flex flex-wrap items-center gap-2">
                    <a href={`https://docs.google.com/spreadsheets/d/${status!.sheetId}`} target="_blank" rel="noopener noreferrer" className={chip}>
                      <ExternalLink className="size-4" aria-hidden="true" />Open sheet
                    </a>
                    <Tip text="It updates by itself. Use this if a row looks old."><button type="button" disabled={!!busy} className={chip}
                      onClick={async () => {
                        setBusy('sync'); setError(''); setSynced(false)
                        try { const id = await (store as SupabaseStore).sheetSync(); setStatus({ ...status!, sheetId: id }); setSynced(true) } catch (e) { setError(messageOf(e)) } finally { setBusy('') }
                      }}><RefreshCw className={cn('size-4', busy === 'sync' && 'breathe')} aria-hidden="true" />{busy === 'sync' ? 'Updating…' : 'Update now'}</button></Tip>
                    <Tip text="New bookings won't be added. The sheet stays in your Drive."><button type="button" disabled={!!busy} className="tap px-2 text-[13.5px] font-medium text-muted-foreground transition-colors hover:text-ink"
                      onClick={() => void run('off', () => (store as SupabaseStore).sheetOff(), { ...status!, sheetId: undefined })}>Stop updating</button></Tip>
                    <span role="status" className="text-[13.5px] text-success">{synced ? 'Up to date' : ''}</span>
                  </div>
                </>
              ) : (
                <>
                  <p className="text-muted-foreground">A copy of your bookings in a Google Sheet in your own Drive, kept up to date. Avasara can only open files it creates.</p>
                  <button type="button" onClick={() => connect('sheet')} disabled={!!busy} className={cn('mt-3', googleBtn)}>
                    <GoogleG className="size-5" />{busy === 'sheet' ? 'Creating your sheet…' : 'Turn on bookings sheet'}
                  </button>
                </>
              )}
            </Row>

            <Row order={2} Icon={Mail} title="Booking emails" state={mailState}>
              {mail === null ? (
                <div aria-busy="true" className="loading-in h-10 rounded-xl bg-muted/70" />
              ) : mailBroken ? (
                <>
                  <p className="text-danger">Google stopped Avasara sending your booking emails (access removed, or your password changed). Turn them on again.</p>
                  <button type="button" onClick={() => mailSwitch(true)} disabled={!!busy} className={cn('mt-3', googleBtn)}><GoogleG className="size-5" />{busy === 'mail' ? 'Turning on…' : 'Turn on booking emails'}</button>
                </>
              ) : mailOn ? (
                <>
                  <p className="text-muted-foreground">When someone books, moves or cancels, you get an email{mail.email ? <> at <span className="font-medium break-words text-ink">{mail.email}</span></> : null}, sent from your own Gmail to yourself.</p>
                  <div className="mt-3"><Tip text="Pauses them. Turning them on again is instant."><button type="button" disabled={!!busy} onClick={() => mailSwitch(false)} className={chip}>{busy === 'mail' ? 'Turning off…' : 'Turn off'}</button></Tip></div>
                </>
              ) : (
                <>
                  <p className="text-muted-foreground">An email to you each time someone books, moves or cancels, with their details and the Meet link. Sent from your own Gmail to yourself: Avasara can only send, never read your mail.</p>
                  {mail.connected
                    ? <Button variant="outline" className="mt-3 rounded-full active:scale-[0.98]" disabled={!!busy} onClick={() => mailSwitch(true)}>{busy === 'mail' ? 'Turning on…' : 'Turn on booking emails'}</Button>
                    : <button type="button" onClick={() => mailSwitch(true)} disabled={!!busy} className={cn('mt-3', googleBtn)}><GoogleG className="size-5" />{busy === 'mail' ? 'Turning on…' : 'Turn on booking emails'}</button>}
                </>
              )}
            </Row>
          </ul>

          <div className="border-t border-line bg-paper/60 px-5 py-2.5">
            <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
              <button type="button" aria-expanded={privacy} onClick={() => setPrivacy((o) => !o)} className="tap flex items-center gap-1.5 py-1.5 text-[13.5px] font-medium text-accent-ink">
                <ShieldCheck className="size-4" aria-hidden="true" />What Avasara can see
                <ChevronDown className={cn('size-4 transition-transform duration-300', privacy && 'rotate-180')} aria-hidden="true" />
              </button>
              {/* For the whole connection, so it shows whichever feature is on (the privacy policy promises it). */}
              {status?.connected && (
                <Button variant="ghost" className="-mr-3 text-muted-foreground hover:text-danger" disabled={!!busy} onClick={async () => {
                  if (await ask({ title: 'Disconnect Google?', body: 'New bookings will stop checking your calendar, adding events, sending invites, updating your sheet and emailing you. Events already there stay.', yes: 'Disconnect', no: 'Stay connected', danger: true }))
                    void run('off', async () => { await (store as SupabaseStore).disconnectCalendar(); setMail({ connected: false, notify: false, healthy: false }) }, { connected: false, healthy: false, calendar: false, mode: status?.mode })
                }}><Unplug className="size-4" aria-hidden="true" />Disconnect Google</Button>
              )}
            </div>
            {privacy && (
              <ul className="enter grid gap-1.5 pt-1 pb-2 text-[13.5px] text-muted-foreground">
                <li><span className="font-medium text-ink">Calendar:</span> only when you are busy, never titles or who you meet.{own ? ' It can change only its own "Avasara" calendar.' : ''}</li>
                <li><span className="font-medium text-ink">Drive:</span> only the sheet it made. Your other files stay closed to it.</li>
                <li><span className="font-medium text-ink">Gmail:</span> it can send to you, never read.</li>
                <li><span className="font-medium text-ink">Any time:</span> disconnect here, or remove Avasara in your Google account.</li>
              </ul>
            )}
          </div>
        </>
      )}
      {error && <p role="alert" className="swap border-t border-line px-5 py-3 text-[14px] text-danger">{error}</p>}
      {question}
    </section>
  )
}

/** The Google mark, the account, and how many of the three features are on (three small bars fill in). */
function Header({ email, count }: { email: string | null; count?: number }) {
  return (
    <header className="flex items-center gap-3 p-4 sm:p-5">
      <span className="grid size-11 shrink-0 place-items-center rounded-full border border-line bg-white dark:bg-[#131314]"><GoogleG className="size-5" /></span>
      <div className="min-w-0 flex-1">
        <h2 id="h-cal" className="font-sans text-[16px] font-semibold">Google</h2>
        <p className="truncate text-[13px] text-muted-foreground">{email ?? 'Calendar, sheet and emails'}</p>
      </div>
      {count !== undefined && (
        <div className="swap flex shrink-0 flex-col items-end gap-1.5">
          <span className="tabular text-[12.5px] font-medium text-muted-foreground">{count} of 3 on</span>
          <span className="flex gap-1" aria-hidden="true">
            {[0, 1, 2].map((i) => (
              <span key={i} className="h-1.5 w-5 overflow-hidden rounded-full bg-muted">
                <span className={cn('block h-full origin-left rounded-full bg-success transition-transform duration-500 ease-out', i < count ? 'scale-x-100' : 'scale-x-0')} style={{ transitionDelay: `${i * 80}ms` }} />
              </span>
            ))}
          </span>
        </div>
      )}
    </header>
  )
}

/** One feature: a tinted icon, its name and state, then what it does and the one thing to press. */
function Row({ order, Icon, title, state, children }: { order: number; Icon: typeof Mail; title: string; state: State; children: ReactNode }) {
  const [label, pill] = PILL[state]
  return (
    <li className="stagger grid grid-cols-[auto_1fr] gap-x-3 px-4 py-4 transition-colors duration-300 hover:bg-paper/50 sm:gap-x-4 sm:px-5" style={{ '--d': order } as CSSProperties}>
      <span className={cn('grid size-10 place-items-center rounded-xl transition-colors duration-500', TILE[state])}><Icon className="size-5" strokeWidth={1.75} aria-hidden="true" /></span>
      <div className="flex min-h-10 min-w-0 flex-wrap items-center gap-x-2.5 gap-y-1">
        <p className="text-[15px] font-semibold">{title}</p>
        <span className={cn('inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[12px] font-semibold transition-colors duration-500', pill)}>
          <span className={cn('size-1.5 rounded-full bg-current', state === 'attention' && 'pulse-dot')} aria-hidden="true" />{label}
        </span>
      </div>
      {/* Phones: the text uses the full width under the icon. Wider: it lines up with the name. */}
      <div key={state} className="swap col-span-2 mt-2 min-w-0 text-[14px] leading-relaxed sm:col-span-1 sm:col-start-2 sm:mt-1">{children}</div>
    </li>
  )
}
