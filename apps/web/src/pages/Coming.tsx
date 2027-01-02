import { useEffect, useRef, useState } from 'react'
import { Link, useLocation, useParams } from 'react-router-dom'
import { AvasaraError } from '@core/model.ts'
import { AddToCalendar } from '@/components/booking/AddToCalendar'
import { GuestShell } from '@/components/booking/GuestShell'
import { PlaceIcon } from '@/components/booking/Place'
import { StillLoading } from '@/components/booking/StillLoading'
import { LoadError } from '@/components/layout/LoadError'
import { Button } from '@/components/ui/button'
import { messageOf, noAnswer } from '@/data/errors'
import { getStore, type ComingBooking } from '@/data/store'
import { useConfirm } from '@/hooks/useConfirm'
import { track } from '@/lib/analytics'
import { firstName } from '@/lib/first-name'
import { guestZone, timeFormatter, zoneLongName } from '@/lib/format'

type State = { b: ComingBooking; /** Answered just now, on this page. */ just?: 'yes' | 'no' } | { failed: string } | 'bad-link' | null
const isCode = (e: unknown, ...codes: string[]) => e instanceof AvasaraError && codes.includes(e.code)

/** "Still coming?", from the link in the host's reminder. Opening it saves nothing: chat apps and mail scanners open links by
 *  themselves, so only a press on a button sends an answer. */
export function Coming() {
  const { id = '', token = '' } = useParams()
  const { hash } = useLocation()
  const key = token || hash.slice(1)
  // A second link opened in the same tab starts afresh: never one booking on screen and another one's buttons.
  return <Answer key={`${id} ${key}`} id={id} token={key} />
}

function Answer({ id, token }: { id: string; token: string }) {
  const [state, setState] = useState<State>(null)
  const [attempt, setAttempt] = useState(0)
  const [problem, setProblem] = useState('')
  const [sending, setSending] = useState(false)
  const [ask, question] = useConfirm()
  const [tz] = useState(guestZone)
  const heading = useRef<HTMLHeadingElement>(null)

  useEffect(() => {
    let alive = true
    getStore().coming('get', id, token).then(
      (b) => { if (alive) setState({ b }) },
      (e) => { if (alive) setState(isCode(e, 'AVA-3006') ? 'bad-link' : { failed: messageOf(e) }) })
    return () => { alive = false }
  }, [id, token, attempt])

  const b = state && typeof state === 'object' && 'b' in state ? state.b : null
  const just = state && typeof state === 'object' && 'b' in state ? state.just : undefined
  const host = b ? firstName(b.hostName) : ''
  const title = state === null ? '' : state === 'bad-link' ? 'This link isn’t valid' : !b ? 'Can’t open your booking'
    : b.status === 'cancelled' ? (just === 'no' ? 'Your booking is cancelled' : 'This booking is already cancelled')
    : b.started ? 'This meeting has already started'
    : b.saidYes ? (just === 'yes' ? `Thanks. ${host} can see that you’re coming.` : 'You said you’re coming')
    : 'Are you still coming?'
  // On the heading, never on a button: a stray Enter must not answer.
  useEffect(() => { if (title) heading.current?.focus() }, [title])

  if (state === null) {
    return (
      <>
        <div className="mx-auto max-w-lg animate-pulse p-10" aria-busy="true"><div className="h-64 rounded-2xl bg-muted" /></div>
        <StillLoading className="px-5" />
      </>
    )
  }
  const h1 = <h1 ref={heading} tabIndex={-1} className="text-2xl outline-none">{title}</h1>
  if (state === 'bad-link') return <GuestShell>{h1}<p className="mt-2 text-muted-foreground">Ask the person who sent it for a new one.</p></GuestShell>
  if (!b) return <GuestShell>{h1}<LoadError className="mt-4" message={'failed' in state ? state.failed : ''} onRetry={() => { setState(null); setAttempt((n) => n + 1) }} /></GuestShell>

  const day = new Intl.DateTimeFormat(undefined, { weekday: 'long', day: 'numeric', month: 'long', timeZone: tz }).format(b.start)
  const when = `${day}, ${timeFormatter(tz).format(b.start)}`
  const open = b.status === 'confirmed' && !b.started

  async function answer(what: 'yes' | 'no') {
    if (what === 'no' && !await ask({ title: 'Give up this time?', body: `${when} becomes free for others.`, yes: 'I can’t come', no: 'Keep my booking', danger: true })) return
    setProblem('')
    setSending(true)
    try {
      const now = await getStore().coming(what, id, token, b!.start)
      const saved = what === 'yes' ? now.saidYes : now.status === 'cancelled'
      setState({ b: now, just: saved ? what : undefined })
      if (!saved) setProblem('The time has changed, so nothing was saved. Look at the new time and answer again.')
      else if (what === 'no') track('guest_cancelled')
    } catch (e) {
      // Started or cancelled meanwhile: show that. Otherwise the buttons stay.
      const now = isCode(e, 'AVA-3007', 'AVA-3010') ? await getStore().coming('get', id, token).catch(() => null) : null
      if (now) setState({ b: now })
      else if (isCode(e, 'AVA-3006')) setState('bad-link')
      else setProblem(noAnswer(e) ? 'We couldn’t hear back. Press it again. It’s safe to repeat.' : messageOf(e))
    } finally {
      setSending(false)
    }
  }

  return (
    <GuestShell>
      {h1}
      {question}
      {just === 'no' && <p className="mt-2 text-muted-foreground">{host} can see this in Avasara.</p>}
      {b.status === 'confirmed' && b.started && <p className="mt-2 text-muted-foreground">Contact {host} if something is wrong.</p>}
      <div className="mt-4 grid gap-1 rounded-2xl border border-line bg-surface p-4 text-[14.5px]">
        <p className="font-semibold wrap-anywhere">{b.eventTitle} with {b.hostName}</p>
        <p className={b.status === 'cancelled' ? 'text-muted-foreground line-through' : ''}>{when} · {b.durationMin} min</p>
        <p className="flex items-center gap-2 text-muted-foreground"><PlaceIcon meeting={b.meeting} />{b.meeting}</p>
        <p className="text-[13px] text-muted-foreground">Times in {zoneLongName(tz, b.start)}</p>
      </div>
      {problem && <p role="alert" className="mt-3 rounded-xl border border-danger/40 bg-danger-tint px-3 py-2.5 text-[14px] text-danger">{problem}</p>}

      {open && !b.saidYes && (
        <div className="mt-5 grid gap-3">
          <Button variant="action" size="lg" disabled={sending} onClick={() => answer('yes')}>Yes, I’m coming</Button>
          <Button variant="outline" size="lg" disabled={sending} onClick={() => answer('no')}>I can’t come</Button>
          <p className="text-[14px] text-muted-foreground">If you can’t come, {host} can give this time to someone else.</p>
        </div>
      )}
      {open && b.saidYes && (
        <div className="mt-5 grid gap-5">
          <div>
            <AddToCalendar event={{ uid: id, start: b.start, end: b.end, title: `${b.eventTitle} with ${b.hostName}`, description: 'Booked with Avasara.' }} />
            <p className="mt-2 text-[13px] text-muted-foreground">Add it only if it isn’t in your calendar yet.</p>
          </div>
          <Button variant="outline" disabled={sending} onClick={() => answer('no')} className="justify-self-start">I can’t come after all</Button>
        </div>
      )}
      {b.status === 'cancelled' && b.hostHandle && (
        <Button variant="action" size="lg" className="mt-5 w-full" asChild><Link to={`/u/${b.hostHandle}`} className="text-on-action no-underline">Pick another time</Link></Button>
      )}
    </GuestShell>
  )
}
