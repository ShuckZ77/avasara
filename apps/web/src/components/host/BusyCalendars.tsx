import { useEffect, useRef, useState } from 'react'
import { CalendarSearch } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { messageOf } from '@/data/errors'
import { getStore } from '@/data/store'
import type { CalendarList, SupabaseStore } from '@/data/supabase-store'
import { connectProblem, googleClientId } from '@/hooks/useGoogle'
import { CALENDAR_LIST_SCOPES, loadGoogleIdentity, requestCalendarCode } from '@/lib/google-identity'

const MAX = 10 // as on the server

/** My Home, Google card: which calendars block time beside the main one. Google's window opens once per look, because the
 *  permission to read calendar names is not kept. */
export function BusyCalendars({ count, email, onCount }: { count: number; email?: string; onCount: (n: number) => void }) {
  const [list, setList] = useState<CalendarList['calendars'] | null>(null)
  const [picked, setPicked] = useState<string[]>([])
  const [account, setAccount] = useState<string | null>(null)
  const [busy, setBusy] = useState<'' | 'list' | 'save'>('')
  const [said, setSaid] = useState('')
  const [error, setError] = useState('')
  const title = useRef<HTMLParagraphElement>(null)
  const store = getStore() as SupabaseStore
  // Loaded before the tap: phones block Google's window if the tap has to wait for it.
  useEffect(() => { loadGoogleIdentity().catch(() => {}) }, [])
  // The button that was pressed is gone: keep the keyboard and screen reader here.
  const show = (calendars: CalendarList['calendars'] | null) => { setList(calendars); requestAnimationFrame(() => title.current?.focus()) }

  async function choose() {
    setBusy('list'); setError(''); setSaid('')
    try {
      const r = await store.listCalendars(await requestCalendarCode(googleClientId()!, CALENDAR_LIST_SCOPES, false, email))
      setPicked(r.chosen); setAccount(r.account)
      show(r.calendars)
    } catch (e) {
      setError(e instanceof Error && e.message === 'access_denied' ? 'Google did not share the list of your calendars. Try again and allow it.' : connectProblem(e))
    } finally { setBusy('') }
  }
  async function save(ids: string[]) {
    setBusy('save'); setError(''); setSaid('')
    try {
      onCount(await store.saveBusyCalendars(ids, account))
      show(null)
      setSaid('Saved.')
    } catch (e) { setError(messageOf(e)) } finally { setBusy('') }
  }

  return (
    <div role="group" aria-labelledby="busy-cals" className="mt-3 rounded-xl border border-line bg-paper/60 p-3">
      <p id="busy-cals" ref={title} tabIndex={-1} className="text-[13.5px] font-semibold outline-none"><CalendarSearch className="mr-1.5 inline size-4 -translate-y-px align-middle text-accent-ink" aria-hidden="true" />Calendars that block your time</p>
      {list === null ? (
        <>
          <p className="mt-1 text-[13.5px] text-muted-foreground">{count ? `Your main calendar and ${count} more.` : 'Your main calendar.'} Guests can't book a time when {count ? 'any of them' : 'it'} has an event marked busy.</p>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <Button variant="outline" size="sm" className="tap" disabled={!!busy} onClick={() => void choose()}>{busy === 'list' ? 'Opening the list…' : count ? 'Change calendars' : 'Add another calendar'}</Button>
            {count > 0 && <Button variant="ghost" size="sm" className="tap text-muted-foreground" disabled={!!busy} onClick={() => void save([])}>Only my main calendar</Button>}
          </div>
          <p className="mt-2 text-[12.5px] text-muted-foreground">Google asks each time, to show the names of your calendars. Avasara doesn't keep the names.</p>
        </>
      ) : list.length === 0 ? (
        <>
          <p className="mt-1 text-[13.5px] text-muted-foreground">We found no other calendar in this Google account. To add one that belongs to someone else, ask them to share it with you in Google Calendar first.</p>
          <Button variant="outline" size="sm" className="tap mt-2" onClick={() => show(null)}>Close</Button>
        </>
      ) : (
        <form onSubmit={(e) => { e.preventDefault(); void save(picked) }}>
          <p className="mt-1 text-[13.5px] text-muted-foreground">Your main calendar always counts. Tick the others that should too.</p>
          <ul className="mt-1.5 max-h-72 overflow-y-auto">
            {list.map((c) => (
              <li key={c.id}>
                <label className="flex min-h-11 cursor-pointer items-center gap-3 py-1.5 text-[14.5px]">
                  <input type="checkbox" className="size-5 shrink-0 accent-[var(--accent-ink)]" checked={picked.includes(c.id)} disabled={!picked.includes(c.id) && picked.length >= MAX}
                    onChange={(e) => setPicked((p) => (e.target.checked ? [...p, c.id] : p.filter((id) => id !== c.id)))} />
                  <span className="min-w-0 [overflow-wrap:anywhere]">{c.name}{!c.own && <span className="block text-[12.5px] text-muted-foreground">Shared with you</span>}</span>
                </label>
              </li>
            ))}
          </ul>
          {picked.length >= MAX && <p className="mt-1 text-[12.5px] text-muted-foreground">{MAX} is the most you can add.</p>}
          <p className="mt-1 text-[12.5px] text-muted-foreground">Avasara stops checking a calendar when you delete it or it is no longer shared with you.</p>
          <div className="mt-2 flex flex-wrap gap-2">
            <Button type="submit" size="sm" className="tap" disabled={!!busy}>{busy === 'save' ? 'Saving…' : 'Save'}</Button>
            <Button type="button" variant="ghost" size="sm" className="tap" disabled={!!busy} onClick={() => show(null)}>Cancel</Button>
          </div>
        </form>
      )}
      <p role="status" className="text-[12.5px] text-success">{said}</p>
      {error && <p role="alert" className="mt-1.5 text-[13.5px] text-danger">{error}</p>}
    </div>
  )
}
