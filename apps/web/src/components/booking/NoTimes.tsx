import { useEffect, useRef, useState } from 'react'
import { addDays } from '@core/tz.ts'
import { Button } from '@/components/ui/button'
import { messageOf } from '@/data/errors'
import { weeksToShow } from '@/lib/format'

const MOST = 12

/** An empty week. Looks ahead week by week, only when asked, and never past the booking window or 12 weeks. Then at the
 *  weeks before this one, so it never says "no free times" while an earlier one has some.
 *  Give it a `key` per week, so moving on forgets the last answer. */
export function NoTimes({ week, windowDays = 60, today, host, look, onFound }: {
  week: number; windowDays?: number; today: string
  /** Who a guest can ask; empty when the host looks at their own times. */ host?: string
  /** How many free times that week has. */ look: (week: number) => Promise<number>; onFound: (week: number) => void
}) {
  const [looking, setLooking] = useState(false)
  const [nothing, setNothing] = useState('')
  const [error, setError] = useState('')
  const gone = useRef(false)
  const result = useRef<HTMLParagraphElement>(null)
  useEffect(() => { if (nothing) result.current?.focus() }, [nothing])
  useEffect(() => { gone.current = false; return () => { gone.current = true } }, [])

  async function find() {
    if (looking) return
    setLooking(true); setError('')
    const last = Math.min(weeksToShow(windowDays) - 1, week + MOST)
    try {
      const ahead = Array.from({ length: last - week }, (_, i) => week + 1 + i)
      const before = Array.from({ length: Math.min(week, MOST) }, (_, i) => i)
      for (const w of [...ahead, ...before]) {
        const free = await look(w)
        if (gone.current) return
        if (free) return onFound(w)
      }
      const end = new Intl.DateTimeFormat(undefined, { day: 'numeric', month: 'long', timeZone: 'UTC' }).format(new Date(addDays(today, windowDays)))
      setNothing(`No free times ${last < week + MOST && week <= MOST ? `up to ${end}` : `in the next ${MOST} weeks`}.${host ? ` Contact ${host.split(' ')[0]}.` : ''}`)
    } catch (e) { if (!gone.current) setError(messageOf(e)) } finally { if (!gone.current) setLooking(false) }
  }

  return (
    <div className="grid justify-items-center gap-3 py-6 text-center text-sm">
      <p ref={result} tabIndex={-1} className="text-muted-foreground outline-none">{nothing || 'No free times this week.'}</p>
      {!nothing && <Button variant="outline" className="aria-disabled:opacity-40" aria-disabled={looking} onClick={find}>{looking ? 'Looking…' : 'Find the next free time'}</Button>}
      {error && <p role="alert" className="text-danger">{error}</p>}
    </div>
  )
}
