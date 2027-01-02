import { useEffect, useRef, useState, type Ref } from 'react'
import { Check } from 'lucide-react'
import { AvasaraError, GOOGLE_MEET, IN_PERSON, usesOwnLink } from '@core/model.ts'
import { GoogleG } from '@/components/brand/GoogleG'
import { Button } from '@/components/ui/button'
import { connectGoogle, connectProblem } from '@/hooks/useGoogle'
import { loadGoogleIdentity } from '@/lib/google-identity'
import { googleBtn } from './CalendarCard'

/** Last step of setup. The link exists already, so leaving here loses nothing. `placed`: the address or own link was saved. */
export function ConnectStep({ meeting, placed, heading, onDone }: { meeting: string; placed: boolean; heading: Ref<HTMLHeadingElement>; onDone: (connected: boolean) => void }) {
  const [state, setState] = useState<'loading' | 'ready' | 'connecting'>('loading')
  const [closed, setClosed] = useState(false)
  const [error, setError] = useState('')
  const gone = useRef(false)
  // Google's script is loaded before the tap: if the tap has to wait for it, phones may block Google's window.
  useEffect(() => {
    gone.current = false
    loadGoogleIdentity().catch(() => {}).then(() => { if (!gone.current) setState('ready') })
    return () => { gone.current = true }
  }, [])

  async function connect() {
    if (state !== 'ready') return
    setState('connecting'); setClosed(false); setError('')
    try {
      await connectGoogle('calendar')
      if (!gone.current) onDone(true)
    } catch (e) {
      if (gone.current) return
      const m = e instanceof Error ? e.message : ''
      if (m === 'popup_closed') setClosed(true)
      else setError(m === 'popup_failed_to_open' ? connectProblem(e)
        : m === 'access_denied' || (e instanceof AvasaraError && e.code === 'AVA-1004') ? 'Google Calendar was not allowed. Connect again and tick all the boxes.'
        : "Couldn't connect. Your link is ready and safe. Try again, or do this later from My Home.")
      setState('ready')
    }
  }

  const invite = meeting === GOOGLE_MEET ? 'Guests get an invite with the Meet link'
    : placed && meeting === IN_PERSON ? 'Guests get an invite with the address'
    : placed && usesOwnLink(meeting) ? 'Guests get an invite with your link' : 'Guests get a calendar invite'
  return (
    <>
      <p className="flex items-center gap-1.5 text-[14px] font-medium text-success"><Check className="size-4" aria-hidden="true" />Your link is ready</p>
      <h1 ref={heading} tabIndex={-1} className="mt-3 text-2xl outline-none">Connect Google Calendar</h1>
      <p className="mt-1 text-[14.5px] text-muted-foreground">One more step, so bookings work properly.</p>
      <ul className="mt-5 grid gap-2.5 text-[15px]">
        {['Guests only see times you are free', 'Each booking goes into your calendar', invite].map((t) => (
          <li key={t} className="flex items-start gap-2"><Check className="mt-1 size-4 shrink-0 text-success" aria-hidden="true" /><span>{t}</span></li>
        ))}
      </ul>
      <button type="button" onClick={connect} aria-disabled={state !== 'ready'} className={`mt-6 max-w-full ${googleBtn}`}>
        <GoogleG className="size-5" />{state === 'loading' ? 'Getting Google ready…' : state === 'connecting' ? 'Connecting…' : 'Connect Google Calendar'}
      </button>
      <p role="status" className="mt-2 text-[14px] empty:hidden">{closed ? 'Not connected yet. Try again when you are ready.' : ''}</p>
      {error && <p role="alert" className="mt-3 rounded-xl border border-danger/40 bg-danger-tint px-3 py-2.5 text-[14px] text-danger">{error}</p>}
      <p className="mt-3 text-[13.5px] text-muted-foreground">If Google shows tick boxes, tick them all.<br />Avasara never sees event titles or who you meet.</p>
      <div className="mt-6 border-t border-line pt-4">
        <Button variant="ghost" className="-ml-4" onClick={() => onDone(false)}>Not now</Button>
        <p className="text-[13.5px] text-muted-foreground">Without it, guests get no invite{meeting === GOOGLE_MEET ? ' and no Meet link' : ''}.</p>
      </div>
    </>
  )
}
