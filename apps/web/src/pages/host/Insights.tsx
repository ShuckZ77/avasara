import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { addDays } from '@core/tz.ts'
import { RoomCard } from '@/components/host/RoomCard'
import { LoadError } from '@/components/layout/LoadError'
import { getStore, type PageViews } from '@/data/store'
import { useHostArea } from '@/hooks/useHostArea'
import { useMyBookings } from '@/hooks/useMyBookings'
import { insights, type Change } from '@/lib/insights'

const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']
const SOURCES: Record<string, string> = { whatsapp: 'WhatsApp', qr: 'QR code', bio: 'Instagram or LinkedIn bio', email: 'Email signature', maps: 'Google Maps', website: 'Your website', host: 'Booked by you', '': 'Link without a tag' }
const shortDay = (d: string) => new Intl.DateTimeFormat(undefined, { day: 'numeric', month: 'short', timeZone: 'UTC' }).format(new Date(`${d}T00:00:00Z`))
const hour = (h: number) => new Intl.DateTimeFormat(undefined, { hour: 'numeric', timeZone: 'UTC' }).format(new Date(Date.UTC(2000, 0, 1, h)))

/** "Is my link working, and when do people want me?" Counts only, no guest names. */
export function Insights() {
  const { host } = useHostArea()
  const { items, error, reload } = useMyBookings()
  const [views, setViews] = useState<PageViews[] | null>(null) // null: not counted yet, or couldn't be read
  const [now] = useState(() => new Date())
  useEffect(() => {
    let alive = true
    getStore().myPageViews().then((v) => { if (alive) setViews(v) }, () => {})
    return () => { alive = false }
  }, [])
  const i = useMemo(() => (items ? insights(items, views ?? [], now, host.profile.timeZone) : null), [items, views, now, host.profile.timeZone])

  return (
    <div className="enter">
      <h1 className="text-3xl">Insights</h1>
      <p className="mt-1 text-[14.5px] text-muted-foreground">The last 4 weeks, compared with the 4 before.</p>
      {error && !i ? <LoadError className="mt-6" message={error} onRetry={reload} /> : !i ? (
        <div aria-busy="true" aria-label="Loading insights" className="mt-6 grid animate-pulse grid-cols-2 gap-3 lg:grid-cols-4">{[0, 1, 2, 3].map((n) => <div key={n} className="h-24 rounded-2xl bg-muted" />)}</div>
      ) : (
        <>
          <dl className="mt-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
            <Tile label="Page visits" value={views?.length ? i.views.now : '–'} note={views?.length ? (i.viewsSince ? `Counting since ${shortDay(i.viewsSince)}` : change(i.views)) : 'No visits counted yet'} />
            <Tile label="Bookings" value={i.bookings.now} note={change(i.bookings)} />
            <Tile label="Visits that book" value={i.conversion === null ? '–' : `${i.conversion}%`} note={i.conversion === null ? 'Needs a week of visits' : 'Bookings per 100 visits'} />
            <Tile label="Cancelled" value={i.cancelled.now} note={change(i.cancelled)} />
          </dl>

          {i.weeks.every((w) => !w.bookings) ? (
            <div className="mt-6 rounded-2xl border border-dashed border-line-strong px-6 py-10 text-center">
              <p className="font-medium">No bookings in the last 8 weeks</p>
              <p className="mt-1 text-sm text-muted-foreground">Share your link to see what works. <Link to="/app" className="underline underline-offset-2">Get your link, QR code and texts</Link></p>
            </div>
          ) : (
            <>
              <Weeks weeks={i.weeks} />
              <div className="mt-6 grid gap-6 md:grid-cols-2">
                <List title="Most wanted times" empty="No meetings yet." rows={i.topTimes.map((t) => [`${DAYS[t.weekday]}, ${hour(t.hour)}`, t.count])} />
                <List title="Where bookings come from" empty="" rows={i.sources.map((s) => [SOURCES[s.src] ?? s.src, s.count])} />
              </div>
            </>
          )}
          {i.attendance && <div className="mt-6"><Attendance {...i.attendance} /></div>}
          <div className="mt-6"><RoomCard bookings={items} meetingTypes={host.eventTypes.length} /></div>
          <p className="mt-6 text-[13px] text-muted-foreground">Visits are anonymous and leave out your own. People who ask browsers not to track them aren't counted, so real visits are a little higher.</p>
        </>
      )}
    </div>
  )
}

const ENOUGH = 10
/** How many came, from the host's own marks. A rate of three meetings would say nothing, so it waits for ten. */
function Attendance({ came, missed, notMarked }: NonNullable<ReturnType<typeof insights>['attendance']>) {
  const marked = came + missed
  return (
    <List title="Did people come?" empty="" rows={[['Came', came], ["Didn't come", missed], ['Not marked', notMarked]]}
      note={`Meetings of the last 8 weeks. ${marked < ENOUGH ? `Mark ${ENOUGH} meetings to see a rate.` : `Didn't come: ${missed} of ${marked} marked meetings (${Math.round((missed / marked) * 100)}%).`}`} />
  )
}

function change({ now, before }: Change): string {
  if (!before) return now ? 'None in the 4 weeks before' : 'None yet'
  if (now === before) return 'Same as before'
  return `${now > before ? 'Up' : 'Down'} from ${before}`
}

function Tile({ label, value, note }: { label: string; value: string | number; note: string }) {
  return (
    <div className="rounded-2xl border border-line bg-surface p-4">
      <dt className="text-[13.5px] text-muted-foreground">{label}</dt>
      <dd className="tabular mt-1 text-2xl font-semibold">{value}</dd>
      <dd className="mt-0.5 text-[12.5px] text-muted-foreground">{note}</dd>
    </div>
  )
}

/** Bookings made per week: one series, so one colour and no legend. Hover, tap or focus a bar for its week. */
function Weeks({ weeks }: { weeks: { from: string; bookings: number }[] }) {
  const [at, setAt] = useState(weeks.length - 1)
  const top = Math.max(...weeks.map((w) => w.bookings))
  const range = (w: { from: string }) => `${shortDay(w.from)} to ${shortDay(addDays(w.from, 6))}`
  return (
    <section aria-labelledby="h-weeks" className="mt-6 rounded-2xl border border-line bg-surface p-5">
      <h2 id="h-weeks" className="font-sans text-[16px] font-semibold">Bookings made each week</h2>
      <p className="tabular mt-1 text-[13.5px] text-muted-foreground"><span className="font-semibold text-ink">{weeks[at].bookings}</span> from {range(weeks[at])}</p>
      <div className="mt-4 grid h-36 grid-cols-8 gap-0.5 border-b border-line-strong" role="group" aria-label="Weeks, oldest first">
        {weeks.map((w, n) => (
          <button key={w.from} type="button" aria-label={`${range(w)}: ${w.bookings}`} aria-pressed={n === at} onMouseEnter={() => setAt(n)} onFocus={() => setAt(n)} onClick={() => setAt(n)} className="flex h-full items-end justify-center rounded-t-md hover:bg-muted">
            <span aria-hidden="true" className={`block w-full max-w-6 rounded-t-[4px] bar-grow bg-accent-ink transition-opacity ${n === at ? '' : 'opacity-60'}`} style={{ height: `${top ? (w.bookings / top) * 100 : 0}%`, animationDelay: `${n * 45}ms` }} />
          </button>
        ))}
      </div>
      <div aria-hidden="true" className="mt-1.5 flex justify-between text-[12px] text-muted-foreground"><span>{shortDay(weeks[0].from)}</span><span>This week</span></div>
    </section>
  )
}

function List({ title, rows, empty, note }: { title: string; rows: [string, number][]; empty: string; note?: string }) {
  return (
    <section className="rounded-2xl border border-line bg-surface p-5">
      <h2 className="font-sans text-[16px] font-semibold">{title}</h2>
      {rows.length ? (
        <ul className="mt-3 grid gap-2 text-[14px]">
          {rows.map(([label, n]) => <li key={label} className="flex justify-between gap-3"><span className="min-w-0 break-words">{label}</span><span className="tabular text-muted-foreground">{n}</span></li>)}
        </ul>
      ) : <p className="mt-3 text-[14px] text-muted-foreground">{empty}</p>}
      {note && <p className="mt-3 text-[13px] text-muted-foreground">{note}</p>}
    </section>
  )
}
