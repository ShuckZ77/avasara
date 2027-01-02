import { useEffect, useRef, useState } from 'react'
import { InviteAgain } from '@/components/host/AfterMeeting'
import { Button } from '@/components/ui/button'
import type { HostBooking } from '@/data/store'
import { firstName } from '@/lib/first-name'
import { cn } from '@/lib/utils'

/** "Did Rahul come?" on a meeting that has started. Gives the mark for beside the name, and the question for below it.
 *  `onMark` shows the new mark at once and takes it back when saving fails. */
export function useCameOrNot(b: HostBooking, onMark?: (b: HostBooking, came: boolean | null) => Promise<void>) {
  const [changing, setChanging] = useState(false)
  const [saving, setSaving] = useState(false)
  const [said, setSaid] = useState('')
  const [failed, setFailed] = useState(false)
  const box = useRef<HTMLDivElement>(null), change = useRef<HTMLButtonElement>(null)
  // A tap replaces the buttons with the mark, or the other way round: the focus goes along.
  const moved = useRef(false)
  const marked = b.status !== 'cancelled' && typeof b.attended === 'boolean'
  const asking = !!onMark && (!marked || changing)
  useEffect(() => {
    if (moved.current) (asking ? box.current?.querySelector('button') : change.current)?.focus()
    moved.current = false
  }, [asking])

  async function mark(came: boolean | null) {
    if (saving) return
    moved.current = true
    setSaving(true); setFailed(false); setSaid(''); setChanging(false)
    try {
      await onMark!(b, came)
      setSaid(came === null ? 'Mark cleared' : came ? 'Marked as came' : "Marked as didn't come")
    } catch {
      moved.current = true
      setFailed(true)
    }
    setSaving(false)
  }

  const pill = marked && (
    <>
      <span className={cn('rounded-full px-2 py-0.5 text-[12px] font-semibold', b.attended ? 'bg-success-tint text-success' : 'bg-warning-tint text-warning')}>{b.attended ? 'Came' : "Didn't come"}</span>
      {onMark && !changing && <button ref={change} type="button" aria-disabled={saving} onClick={() => { if (!saving) { moved.current = true; setChanging(true) } }} aria-label={`Change whether ${b.guestName} came`} className="tap text-[13px] font-medium text-accent-ink hover:underline">Change</button>}
    </>
  )
  const row = onMark && (
    <>
      {asking && (
        <div ref={box} role="group" aria-label={`Did ${b.guestName} come?`} className="mt-2.5">
          <p className="mb-1.5 text-[13.5px] font-medium">Did {firstName(b.guestName)} come?</p>
          <div className="flex flex-wrap gap-1.5">
            <Button variant="outline" onClick={() => mark(true)}>Came</Button>
            <Button variant="outline" onClick={() => mark(false)}>Didn't come</Button>
            {marked && <Button variant="ghost" onClick={() => mark(null)}>Clear</Button>}
          </div>
        </div>
      )}
      <span role="status" className="sr-only">{said}</span>
      {failed && <p role="alert" className="mt-1.5 text-[13.5px] text-danger">Couldn't save. Try again.</p>}
      {b.attended === false && !asking && <InviteAgain b={b} />}
    </>
  )
  return { pill, row }
}
