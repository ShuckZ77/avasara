import { useEffect, useState } from 'react'
import { ChevronDown, Gauge } from 'lucide-react'
import { LIMITS, MAX_MEETING_TYPES, NOTE_MAX } from '@core/limits.ts'
import type { HostBooking } from '@/data/store'
import { HOST_DAY, roomLine } from '@/lib/room'
import { cn } from '@/lib/utils'

const [[PER_HOUR], [PER_DAY]] = LIMITS.email
const MOVES = LIMITS.move[0][0]

/** Insights: how much room is left, and the honest limits. Numbers come from the same list the server enforces. */
export function RoomCard({ bookings, meetingTypes }: { bookings: HostBooking[] | null; meetingTypes: number }) {
  const [open, setOpen] = useState(false)
  const [since] = useState(() => Date.now() - 86_400_000)
  const today = bookings?.filter((b) => b.createdAt.getTime() > since).length ?? 0
  return (
    <section aria-labelledby="h-room" className="rounded-2xl border border-line bg-surface p-5">
      <h2 id="h-room" className="flex items-center gap-2.5 font-sans text-[16px] font-semibold"><span className="grid size-8 place-items-center rounded-lg bg-action-tint text-accent-ink"><Gauge className="size-4" aria-hidden="true" /></span>Room to grow</h2>
      <div className="mt-3 grid gap-4 sm:grid-cols-2 sm:gap-6">
        <Meter label="Bookings in the last 24 hours" used={today} most={HOST_DAY} line={bookings ? roomLine(today) : ''} />
        <Meter label="Meeting types" used={meetingTypes} most={MAX_MEETING_TYPES} line="Mix short calls, classes and visits." />
      </div>
      <button type="button" aria-expanded={open} onClick={() => setOpen((o) => !o)} className="tap mt-4 flex items-center gap-1 text-[14px] font-medium text-accent-ink">
        Good to know <ChevronDown className={cn('size-4 transition-transform', open && 'rotate-180')} aria-hidden="true" />
      </button>
      {open && (
        <ul className="enter mt-2 grid list-disc gap-1.5 pl-5 text-[14px]">
          <li>One guest can book {PER_HOUR} times an hour and {PER_DAY} a day. That stops pranks, not regulars.</li>
          <li>A booking can be moved {MOVES} times a day. You can always cancel; a guest can until the meeting starts.</li>
          <li>A private note on a booking holds {NOTE_MAX.toLocaleString('en')} characters, about 150 words.</li>
          <li>Reminders don’t send themselves yet. Use Remind on any upcoming booking.</li>
          <li>Google sends the invites, so guests get an email only while Google Calendar is connected.</li>
        </ul>
      )}
    </section>
  )
}

function Meter({ label, used, most, line }: { label: string; used: number; most: number; line: string }) {
  const [on, setOn] = useState(false)
  useEffect(() => { const t = requestAnimationFrame(() => setOn(true)); return () => cancelAnimationFrame(t) }, []) // fills up on arrival
  const part = Math.min(100, (used / most) * 100)
  return (
    <div>
      <p className="flex items-baseline justify-between gap-3 text-[14px]"><span>{label}</span><span className="tabular whitespace-nowrap text-muted-foreground"><b className="font-semibold text-ink">{used}</b> of {most}</span></p>
      <div role="meter" aria-label={label} aria-valuemin={0} aria-valuemax={most} aria-valuenow={Math.min(used, most)} className="mt-1.5 h-2 overflow-hidden rounded-full bg-action-tint">
        <div className="h-full rounded-full bg-accent-ink transition-[width] duration-1000 ease-out motion-reduce:transition-none" style={{ width: on && used ? `max(8px, ${part}%)` : '0%' }} />
      </div>
      <p className="mt-1.5 min-h-5 text-[13px] text-muted-foreground">{line}</p>
    </div>
  )
}
