import { useState, type CSSProperties } from 'react'
import { CalendarDays } from 'lucide-react'
import { Link } from 'react-router-dom'
import { BookingItem } from '@/components/host/BookingItem'
import { LoadError } from '@/components/layout/LoadError'
import type { HostBooking } from '@/data/store'
import { useComingLinks } from '@/hooks/useComingLinks'
import { useHostArea } from '@/hooks/useHostArea'
import type { useMyBookings } from '@/hooks/useMyBookings'
import { useNow } from '@/hooks/useNow'
import { agenda } from '@/lib/agenda'
import { timeFormatter } from '@/lib/format'
import { useNewMark } from '@/lib/new-mark'
import { cn } from '@/lib/utils'

const FIRST = 3
type Day = 'today' | 'tomorrow'

/** My Home: everyone who comes today and tomorrow, each with Remind. Three a day at first; the rest opens in place. */
export function TodayTomorrow({ items, error, reload, className, style }: ReturnType<typeof useMyBookings> & { className?: string; style?: CSSProperties }) {
  const { host } = useHostArea()
  const now = useNow()
  const coming = useComingLinks(items)
  const [all, setAll] = useState<Partial<Record<Day, boolean>>>({})
  const tz = host.profile.timeZone
  const a = agenda(items, now, tz)
  const count = a.today.length + a.tomorrow.length
  const shown = (day: Day) => (all[day] ? a[day] : a[day].slice(0, FIRST))
  const isNew = useNewMark(host.profile.id, items, [...shown('today'), ...shown('tomorrow')])
  const newLater = (items ?? []).filter((b) => isNew(b) && b.start.getTime() > now && !a.today.includes(b) && !a.tomorrow.includes(b)).length
  const when = (b: HostBooking) => `${new Intl.DateTimeFormat(undefined, { weekday: 'short', day: 'numeric', month: 'short', timeZone: tz }).format(b.start)}, ${timeFormatter(tz).format(b.start)}`
  return (
    <section aria-labelledby="h-bookings" className={cn('rounded-2xl border border-line bg-surface p-5', className)} style={style}>
      <h2 id="h-bookings" className="flex items-center gap-2 font-sans max-sm:gap-1.5 text-[16px] font-semibold">
        <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-action-tint text-accent-ink"><CalendarDays className="size-4" aria-hidden="true" /></span>Today and tomorrow
        {count > 0 && <span className="tabular swap rounded-full bg-action-tint px-2 text-[12.5px]">{count}</span>}
        <Link to="/app/bookings" className="tap -mr-2.5 ml-auto shrink-0 rounded-full py-1 pr-2.5 text-[13px] font-medium transition-colors hover:bg-action-tint">See all</Link>
      </h2>
      {error && items === null ? (
        <LoadError className="mt-3" message={error} onRetry={reload} />
      ) : items === null ? (
        <div aria-busy="true" className="loading-in mt-3 h-14 rounded-xl bg-muted" />
      ) : (
        <>
          {(['today', 'tomorrow'] as const).map((day) => a[day].length > 0 && (
            <div key={day} className="mt-3">
              <h3 className="mb-1 font-sans text-[12.5px] font-medium text-muted-foreground">{day === 'today' ? 'Today' : 'Tomorrow'}</h3>
              <ul className="grid gap-2">
                {shown(day).map((b) => <BookingItem key={b.id} b={b} timeZone={tz} isNew={isNew(b)} remindAs={b.start.getTime() > now ? host.profile.name : undefined} coming={coming[b.id]} compact />)}
              </ul>
              {a[day].length > FIRST && (
                <button type="button" aria-expanded={!!all[day]} onClick={() => setAll({ ...all, [day]: !all[day] })} className="tap mt-2.5 text-[14px] font-medium text-accent-ink hover:underline">
                  {all[day] ? 'Show fewer' : `${a[day].length - FIRST} more ${day}`}
                </button>
              )}
            </div>
          ))}
          {count > 0
            ? a.later && <p className="mt-3 text-[13.5px] text-muted-foreground">Next after that: {when(a.later)}</p>
            : <p className="mt-3 text-sm text-muted-foreground">{a.later ? `Nothing today or tomorrow. Next: ${when(a.later)}.` : items.length ? 'Nothing coming up. Share your link to get the next one.' : 'No bookings yet. Share your link to get the first one.'}</p>}
          {newLater > 0 && <p className="mt-2 text-[14px]"><Link to="/app/bookings" className="tap font-medium">{newLater} new {newLater === 1 ? 'booking' : 'bookings'} for {newLater === 1 ? 'a later day' : 'later days'}</Link></p>}
        </>
      )}
    </section>
  )
}
