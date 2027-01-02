import { useEffect, useMemo, useRef, useState } from 'react'
import { ChevronLeft, ChevronRight, MessageCircle, X } from 'lucide-react'
import { addDays, toZoned, zonedToUtc } from '@core/tz.ts'
import type { HostAccount } from '@core/model.ts'
import { DayStrip } from '@/components/booking/DayStrip'
import { NoTimes } from '@/components/booking/NoTimes'
import { SlotPicker } from '@/components/booking/SlotPicker'
import { CopyBox } from '@/components/host/CopyBox'
import { LoadError } from '@/components/layout/LoadError'
import { Button } from '@/components/ui/button'
import { messageOf } from '@/data/errors'
import { getStore } from '@/data/store'
import { useNow } from '@/hooks/useNow'
import { track } from '@/lib/analytics'
import { noonOf, timeFormatter, weeksToShow, zoneLongName } from '@/lib/format'
import { offerText, shortDay } from '@/lib/host-messages'
import { linkFor } from '@/lib/links'
import { tagged } from '@/lib/source'

const WEEK = 7
const MOST = 3

/** The host picks up to three of their free times and gets a text with them and the link. Nothing is held: the first to
 *  book a time gets it, and the text says so. Times come from the slot engine, like on the booking page. */
export function OfferTimes({ host }: { host: HostAccount }) {
  const { handle, timeZone: tz } = host.profile
  const types = host.eventTypes.filter((e) => e.active)
  const [slug, setSlug] = useState(types[0]?.slug)
  const type = types.find((e) => e.slug === slug) ?? types[0]
  const clock = useNow(), now = new Date(clock)
  const [week, setWeek] = useState(0)
  const [dayIdx, setDayIdx] = useState<number | null>(null)
  const [picked, setPicks] = useState<Date[]>([])
  const picks = picked.filter((p) => p.getTime() > clock) // left open: a time that has passed is no offer
  const [full, setFull] = useState(false)
  const [free, setFree] = useState<{ key: string; slots: Date[]; error?: string } | null>(null)
  const [tries, setTries] = useState(0)
  const dayLine = useRef<HTMLParagraphElement>(null), jumped = useRef(false)
  const fmt = useMemo(() => ({
    dow: new Intl.DateTimeFormat(undefined, { weekday: 'short', timeZone: tz }),
    long: new Intl.DateTimeFormat(undefined, { weekday: 'long', day: 'numeric', month: 'long', timeZone: tz }),
    time: timeFormatter(tz),
  }), [tz])
  const today = toZoned(now, tz).date
  const timesIn = (w: number) => getStore().getFreeSlots({ handle, eventSlug: type.slug, from: zonedToUtc(addDays(today, w * WEEK), '00:00', tz), to: zonedToUtc(addDays(today, (w + 1) * WEEK), '00:00', tz) })
  const key = `${type.slug}|${week}|${today}|${tries}`
  useEffect(() => {
    let alive = true
    timesIn(week).then((slots) => { if (alive) setFree({ key, slots }) }, (e) => { if (alive) setFree({ key, slots: [], error: messageOf(e) }) })
    return () => { alive = false }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `key` holds all that changes
  }, [key])
  const loading = free?.key !== key
  useEffect(() => { if (jumped.current && !loading) { jumped.current = false; dayLine.current?.focus() } }, [loading])

  const days = loading ? [] : Array.from({ length: WEEK }, (_, i) => {
    const date = addDays(today, week * WEEK + i), noon = noonOf(date, tz)
    const slots = free!.slots.filter((s) => toZoned(s, tz).date === date)
    return { date, slots, label: fmt.dow.format(noon), isToday: date === today, dayNum: Number(date.slice(8, 10)), long: fmt.long.format(noon), count: slots.length }
  })
  const firstOpen = days.findIndex((d) => d.count > 0)
  const active = dayIdx !== null && days[dayIdx]?.count ? dayIdx : Math.max(firstOpen, 0)
  const day = days[active]

  const go = (w: number) => { setWeek(w); setDayIdx(null) }
  const label = (s: Date) => `${shortDay(s, tz)}, ${fmt.time.format(s)}`
  function toggle(s: Date) {
    const on = picks.some((p) => p.getTime() === s.getTime())
    setFull(!on && picks.length >= MOST)
    if (on) setPicks(picks.filter((p) => p.getTime() !== s.getTime()))
    else if (picks.length < MOST) setPicks([...picks, s].sort((a, b) => a.getTime() - b.getTime()))
  }
  const url = linkFor(handle) + (types.length > 1 ? `?meeting=${type.slug}` : '')
  const text = offerText(type, picks, tz, tagged(url, 'whatsapp'))

  return (
    <section aria-labelledby="h-offer" className="enter mt-4 border-t border-line pt-4">
      <h3 id="h-offer" className="font-sans text-[15px] font-semibold">Offer times</h3>
      <p className="mt-0.5 text-[13.5px] text-muted-foreground">Pick up to {MOST} free times and send them to one person. They stay open to everyone until someone books.</p>
      <div className="mt-3 flex flex-wrap items-end justify-between gap-3">
        {types.length > 1
          ? <label className="grid min-w-0 gap-1.5 text-[14px] font-medium">Meeting
              <select value={type.slug} onChange={(e) => { setSlug(e.target.value); setPicks([]); setFull(false); go(0) }} className="h-11 max-w-full min-w-0 rounded-lg border border-input bg-surface px-2 text-base font-normal">
                {types.map((e) => <option key={e.slug} value={e.slug}>{e.title}, {e.durationMin} min</option>)}
              </select>
            </label>
          : <p className="text-[14px] font-medium">{type.title}, {type.durationMin} min</p>}
        <div className="flex gap-1">
          <Button variant="outline" size="icon" aria-label="Previous week" disabled={week === 0} onClick={() => go(week - 1)}><ChevronLeft className="size-4" /></Button>
          <Button variant="outline" size="icon" aria-label="Next week" disabled={week >= weeksToShow(type.windowDays) - 1} onClick={() => go(week + 1)}><ChevronRight className="size-4" /></Button>
        </div>
      </div>

      {loading || !day ? <div aria-busy="true" aria-label="Loading times" className="mt-3 h-48 animate-pulse rounded-xl bg-muted" />
        : free!.error ? <LoadError className="mt-3" message={free!.error} onRetry={() => setTries((n) => n + 1)} />
        : <>
            <DayStrip className="mt-3" days={days} active={active} onSelect={setDayIdx} />
            <p ref={dayLine} tabIndex={-1} className="mt-4 mb-2 text-[13px] text-muted-foreground outline-none">{day.long}, {zoneLongName(tz, day.slots[0] ?? now)}</p>
            {firstOpen === -1
              ? <NoTimes key={key} week={week} windowDays={type.windowDays} today={today} look={async (w) => (await timesIn(w)).length} onFound={(w) => { jumped.current = true; go(w) }} />
              : <SlotPicker key={day.date} slots={day.slots} timeZone={tz} picked={picks} onPick={toggle} />}
          </>}

      <p role="status" className="mt-3 text-[13.5px] text-muted-foreground">{full ? `${MOST} times is the most. Remove one to pick another.` : picks.length ? `${picks.length} of ${MOST} picked` : 'Nothing picked yet.'}</p>
      {picks.length > 0 && (
        <>
          <ul className="mt-2 flex flex-wrap gap-2" aria-label="Times to offer">
            {picks.map((s) => (
              <li key={s.getTime()}>
                <button type="button" onClick={() => toggle(s)} aria-label={`Remove ${label(s)}`} className="tabular inline-flex min-h-10 items-center gap-1.5 rounded-full border border-accent-ink bg-action-tint px-3 text-[14px]">{label(s)}<X className="size-3.5" aria-hidden="true" /></button>
              </li>
            ))}
          </ul>
          <div className="mt-3"><CopyBox prose text={text} label="the text with these times" onCopy={() => track('link_shared', { via: 'copy' })} /></div>
          <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-2">
            {/* WhatsApp click-to-chat, without a number: the host picks the chat. https://faq.whatsapp.com/5913398998672934 */}
            <Button asChild><a href={`https://wa.me/?text=${encodeURIComponent(text)}`} target="_blank" rel="noopener noreferrer" onClick={() => track('link_shared', { via: 'whatsapp' })} className="no-underline"><MessageCircle className="size-4" aria-hidden="true" />Open in WhatsApp</a></Button>
            <span className="text-[13px] text-muted-foreground">You choose the chat and press Send.</span>
          </div>
        </>
      )}
    </section>
  )
}
