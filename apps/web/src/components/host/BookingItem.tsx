import { useEffect, useRef } from 'react'
import { AfterMeeting } from '@/components/host/AfterMeeting'
import { BookingActions } from '@/components/host/BookingActions'
import { BookingContact, RemindButton } from '@/components/host/BookingContact'
import { useCameOrNot } from '@/hooks/useCameOrNot'
import { FromGuest } from '@/components/host/FromGuest'
import { HostNote } from '@/components/host/HostNote'
import type { HostBooking } from '@/data/store'
import { Button } from '@/components/ui/button'
import { firstName } from '@/lib/first-name'
import { timeFormatter } from '@/lib/format'
import { cn } from '@/lib/utils'

interface ItemProps {
  b: HostBooking
  timeZone: string
  onCancel?: (b: HostBooking) => void
  /** The host's name, to offer a ready-written reminder (opens WhatsApp or the host's email app; the host presses Send). */
  remindAs?: string
  /** The guest's "Still coming?" link, for that reminder. */
  coming?: string
  lastTime?: { day: string; text: string }
  /** Made since the last visit here. */
  isNew?: boolean
  /** The host came for this one, from an alert. */
  found?: boolean
  /** The host deleted its event in Google Calendar. */
  removed?: boolean
  /** My Home: the meeting and Remind, nothing else. */
  compact?: boolean
  /** The meeting has started: ask if they came. */
  onMark?: (b: HostBooking, came: boolean | null) => Promise<void>
  /** It is over: Book next and a thank-you. */
  over?: boolean
}

/** One booking for the host: time, guest, contact buttons, notes, move and cancel. */
export function BookingItem({ b, timeZone, onCancel, remindAs, coming, lastTime, isNew, found, removed, compact = false, onMark, over }: ItemProps) {
  const t = timeFormatter(timeZone)
  const cancelled = b.status === 'cancelled'
  const came = useCameOrNot(b, onMark)
  const card = useRef<HTMLLIElement>(null)
  useEffect(() => { if (found) { card.current?.focus({ preventScroll: true }); card.current?.scrollIntoView({ block: 'center' }) } }, [found])
  return (
    // Phones and tablets: time on top, details full width, then Move and Cancel in a row. From 1024 px: time | details | Move, Cancel.
    <li ref={card} tabIndex={found ? -1 : undefined} className={cn('grid grid-cols-[1fr_auto] items-start gap-x-3 gap-y-1.5 rounded-xl border bg-surface px-4 py-3 lg:grid-cols-[6.5rem_1fr_auto]', cancelled ? 'border-dashed border-line' : 'border-line', found && 'border-gold outline-2 outline-gold')}>
      <div className="tabular order-1 text-[14px] font-semibold whitespace-nowrap">
        {t.format(b.start)}
        {!compact && <span className="ml-1.5 text-[12.5px] font-normal text-muted-foreground lg:ml-0 lg:block">{b.durationMin} min</span>}
      </div>
      <div className="order-3 col-span-2 min-w-0 lg:order-2 lg:col-span-1">
        <p className="flex flex-wrap items-center gap-2 font-medium">
          <span className={cn('min-w-0 wrap-anywhere', cancelled && 'text-muted-foreground line-through')}>{b.guestName}</span>
          {came.pill}
          {isNew && <span className="rounded-full bg-action-tint px-2 py-0.5 text-[12px] font-semibold text-accent-ink">New</span>}
          {b.saidYes && remindAs && !cancelled && <span className="rounded-full bg-success-tint px-2 py-0.5 text-[12px] font-semibold text-success">Said yes</span>}
          {cancelled && <span className="rounded-full bg-danger-tint px-2 py-0.5 text-[12px] text-danger">{b.lateCancel ? 'Cancelled late' : 'Cancelled'}</span>}
        </p>
        <p className="text-[13.5px] text-muted-foreground">{b.eventTitle}{compact && `, ${b.durationMin} min`} · {b.meeting}</p>
        {removed && !cancelled && (
          <div className="my-2 rounded-xl border border-gold bg-paper p-3 text-[14px]">
            <p className="font-medium">Removed in Google: cancel this booking?</p>
            <p className="mt-0.5 text-[13.5px] text-muted-foreground">It is still booked here, so {firstName(b.guestName)} may come.</p>
            {onCancel && <Button variant="outline" className="mt-2.5 text-danger" onClick={() => onCancel(b)}>Cancel booking</Button>}
          </div>
        )}
        {!compact && (
          <>
            <p className="flex flex-wrap gap-x-3 text-[13.5px] text-muted-foreground">
              <span className="min-w-0 break-words">{b.guestEmail}{b.guestVerified && ' · Google email'}</span>{b.guestPhone && <span>{b.guestPhone}</span>}
            </p>
            {came.row}
            <BookingContact b={b} timeZone={timeZone} remindAs={remindAs} coming={coming} />
          </>
        )}
        {!compact && <FromGuest b={b} />}
        {!compact && <HostNote b={b} lastTime={lastTime} />}
      </div>
      {compact && remindAs && <div className="order-2 -my-1.5 -mr-1.5 lg:order-3"><RemindButton b={b} timeZone={timeZone} hostName={remindAs} coming={coming} /></div>}
      {over ? <AfterMeeting b={b} /> : <BookingActions b={b} onCancel={onCancel} />}
    </li>
  )
}
