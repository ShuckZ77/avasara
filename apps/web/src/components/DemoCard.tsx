import { useState } from 'react'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'

/**
 * Interactive preview of the guest booking flow on the landing page.
 * Sample data only; the real page (Day 5) gets times from the slot engine.
 */
const DAYS = [
  { dow: 'Mon', d: 14, times: ['09:30', '10:00', '12:00', '14:30', '16:00', '17:30'] },
  { dow: 'Tue', d: 15, times: ['10:00', '10:30', '11:00', '14:00', '15:30', '16:00'] },
  { dow: 'Wed', d: 16, times: ['09:00', '11:30', '13:00', '15:00', '16:30', '18:00'] },
  { dow: 'Thu', d: 17, times: ['10:00', '12:30', '14:00', '15:00', '17:00', '18:30'] },
  { dow: 'Fri', d: 18, times: ['09:00', '09:30', '11:00', '13:30', '16:00', '17:00'] },
]

export function DemoCard({ className }: { className?: string }) {
  const [dayIdx, setDayIdx] = useState(1)
  const [time, setTime] = useState<string | null>(null)
  const [booked, setBooked] = useState(false)
  const day = DAYS[dayIdx]

  return (
    <section
      aria-label="Try the booking page"
      className={cn('relative overflow-hidden rounded-2xl border border-line bg-surface p-5 sm:p-6 lift', className)}
    >
      <div className="flex items-center gap-3">
        <span className="grid size-11 place-items-center rounded-full bg-action-tint font-semibold">PS</span>
        <div>
          <p className="font-semibold">Priya Sharma</p>
          <p className="text-[13.5px] text-muted-foreground">30-min intro call · Google Meet</p>
        </div>
      </div>

      <div className="mt-5 flex gap-2 overflow-x-auto pb-1" role="group" aria-label="Pick a day">
        {DAYS.map((d, i) => (
          <button
            key={d.d}
            type="button"
            aria-pressed={i === dayIdx}
            onClick={() => { setDayIdx(i); setTime(null) }}
            className={cn(
              'w-14 shrink-0 rounded-[10px] border py-2 text-center transition-colors duration-150',
              i === dayIdx ? 'border-accent-ink bg-action-tint' : 'border-line-strong hover:border-gold',
            )}
          >
            <span className="block text-[11.5px] text-muted-foreground">{d.dow}</span>
            <span className="tabular block text-[17px] font-semibold">{d.d}</span>
          </button>
        ))}
      </div>

      <p className="mt-4 mb-2 text-[13px] text-muted-foreground">Pick a time · {day.dow} {day.d} Dec</p>
      <div key={day.d} className="grid animate-slot-in grid-cols-3 gap-2" role="group" aria-label="Pick a time">
        {day.times.map((t) => {
          const on = t === time
          return (
            <button
              key={t}
              type="button"
              aria-pressed={on}
              onClick={() => setTime(t)}
              className={cn(
                'tabular rounded-[10px] py-2.5 text-[15px] transition-[background-color,border-color,transform] duration-150 active:scale-[0.97]',
                on
                  ? 'border-2 border-accent-ink bg-action font-semibold text-on-action'
                  : 'border border-line-strong hover:border-gold',
              )}
            >
              {t}
            </button>
          )
        })}
      </div>

      <Button variant="action" size="lg" className="mt-4 w-full" disabled={!time} onClick={() => setBooked(true)}>
        {time ? `Confirm ${day.dow} ${day.d} Dec · ${time}` : 'Confirm'}
      </Button>
      <p className="mt-3 text-[12.5px] text-muted-foreground">Times shown in Asia/Kolkata</p>

      {/* Confirmation: slides up, check mark draws once. */}
      <div
        aria-live="polite"
        className={cn(
          'absolute inset-0 grid place-items-center bg-surface p-6 text-center transition-[opacity,transform] duration-[220ms] ease-out',
          booked ? 'translate-y-0 opacity-100' : 'pointer-events-none translate-y-4 opacity-0',
        )}
      >
        {booked && (
          <div>
            <div className="mx-auto mb-4 grid size-18 place-items-center rounded-full bg-success-tint">
              <svg width="34" height="34" viewBox="0 0 24 24" aria-hidden="true">
                <path
                  d="M5 12.5l4.5 4.5L19 7.5"
                  className="animate-draw fill-none stroke-success [stroke-dasharray:30] [stroke-dashoffset:30]"
                  strokeWidth={3}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            </div>
            <h3 className="text-2xl">You're booked</h3>
            <p className="mt-1.5 mb-5 text-muted-foreground">
              {day.dow} {day.d} Dec · {time} with Priya Sharma.
              <br />
              An invite is on its way to your email.
            </p>
            <Button variant="outline" onClick={() => { setBooked(false); setTime(null) }}>
              Try again
            </Button>
          </div>
        )}
      </div>
    </section>
  )
}
