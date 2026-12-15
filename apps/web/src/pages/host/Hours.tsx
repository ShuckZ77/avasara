import { useState } from 'react'
import { CalendarOff, X } from 'lucide-react'
import { AvasaraError } from '@core/model.ts'
import { toZoned } from '@core/tz.ts'
import type { WeeklyHours } from '@core/types.ts'
import { Button } from '@/components/ui/button'
import { HoursEditor } from '@/components/host/HoursEditor'
import { SaveStatus, type SaveState } from '@/components/host/SaveStatus'
import { getStore } from '@/data/store'
import { Tip } from '@/components/ui/tip'
import { useHostArea } from '@/hooks/useHostArea'
import { noonOf, zoneLongName } from '@/lib/format'

/** Weekly hours and days off. */
export function Hours() {
  const { host, setHost } = useHostArea()
  const [weekly, setWeekly] = useState<WeeklyHours[]>(host.availability.weekly)
  const [newDay, setNewDay] = useState('')
  const [status, setStatus] = useState<SaveState>({ kind: 'idle' })
  const tz = host.profile.timeZone
  const [today] = useState(() => toZoned(new Date(), tz).date)
  const daysOff = host.availability.overrides.filter((o) => o.ranges.length === 0).map((o) => o.date).filter((d) => d >= today)
  const dirty = JSON.stringify(weekly) !== JSON.stringify(host.availability.weekly)
  const bad = weekly.length === 0 || weekly.some((w) => !(w.end > w.start))
  const fmt = new Intl.DateTimeFormat(undefined, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric', timeZone: tz })

  async function run(op: () => ReturnType<ReturnType<typeof getStore>['saveHours']>): Promise<boolean> {
    setStatus({ kind: 'saving' })
    try {
      setHost(await op())
      setStatus({ kind: 'saved' })
      return true
    } catch (e) {
      setStatus({ kind: 'error', message: e instanceof AvasaraError ? e.message : 'Something went wrong. Nothing was changed.', retry: () => void run(op) })
      return false
    }
  }

  return (
    <div className="enter">
      <h1 className="text-3xl">Hours</h1>
      <p className="mt-1 text-[14.5px] text-muted-foreground">When people can book you. Times in {zoneLongName(tz)} (change it in Profile).</p>

      <section aria-labelledby="h-week" className="mt-6 rounded-2xl border border-line bg-surface p-4 sm:p-5">
        <h2 id="h-week" className="mb-4 font-sans text-[16px] font-semibold">Weekly hours</h2>
        <HoursEditor value={weekly} onChange={setWeekly} />
        <div className="mt-4 flex flex-wrap items-center gap-3">
          <Button variant="action" disabled={!dirty || bad || status.kind === 'saving'} onClick={() => run(() => getStore().saveHours(weekly))}>Save hours</Button>
          {dirty && <Button variant="ghost" onClick={() => setWeekly(host.availability.weekly)}>Undo changes</Button>}
          <SaveStatus state={status} />
        </div>
      </section>

      <section aria-labelledby="h-off" className="mt-6 rounded-2xl border border-line bg-surface p-4 sm:p-5">
        <h2 id="h-off" className="flex items-center gap-2 font-sans text-[16px] font-semibold"><CalendarOff className="size-4 text-accent-ink" aria-hidden="true" />Days off</h2>
        <p className="mt-1 text-[14px] text-muted-foreground">Holidays or busy days. No one can book you on these dates.</p>
        <div className="mt-4 flex flex-wrap items-end gap-2">
          <label className="grid gap-1.5 text-[14px] font-medium">Date
            <input type="date" min={today} value={newDay} onChange={(e) => setNewDay(e.target.value)} className="h-10 rounded-lg border border-input bg-surface px-2" />
          </label>
          <Button variant="outline" disabled={!newDay || daysOff.includes(newDay)} onClick={async () => { if (await run(() => getStore().setDaysOff([...daysOff, newDay]))) setNewDay('') }}>Add day off</Button>
        </div>
        {daysOff.length > 0 ? (
          <ul className="mt-4 flex flex-wrap gap-2" aria-label="Upcoming days off">
            {daysOff.map((d) => (
              <li key={d} className="flex items-center gap-1 rounded-full border border-line-strong bg-paper py-1 pr-1 pl-3 text-[14px]">
                {fmt.format(noonOf(d, tz))}
                <Tip text="Open this day for bookings again"><button type="button" aria-label={`Remove day off ${d}`} onClick={() => run(() => getStore().setDaysOff(daysOff.filter((x) => x !== d)))} className="grid size-7 place-items-center rounded-full hover:bg-muted">
                  <X className="size-3.5" aria-hidden="true" />
                </button></Tip>
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-4 text-[14px] text-muted-foreground">No days off planned.</p>
        )}
      </section>
    </div>
  )
}
