import { useEffect, useState, type CSSProperties } from 'react'
import { MessageCircle } from 'lucide-react'
import { Link } from 'react-router-dom'
import { Button } from '@/components/ui/button'
import type { Google } from '@/hooks/useGoogle'
import { track } from '@/lib/analytics'
import { loadGoogleIdentity } from '@/lib/google-identity'
import { shareOnWhatsApp } from '@/lib/host-messages'
import type { Next } from '@/lib/next-step'

/** My Home: at most one card, with the one thing worth doing next (lib/next-step.ts). */
export function NextStep({ step, google, url, onLater, onPress, style }: { step: Next; google: Google; url: string; onLater: () => void; onPress: () => void; style?: CSSProperties }) {
  const [error, setError] = useState('')
  const { kind, meeting } = step
  const withGoogle = kind === 'reconnect' || kind === 'connect'
  // Loaded before the tap, or the phone may block Google's window.
  useEffect(() => { if (withGoogle) loadGoogleIdentity().catch(() => {}) }, [withGoogle])

  const [title, line, action] = {
    reconnect: ['Reconnect Google Calendar', 'Booking stops 48 hours after the connection breaks, until you reconnect.', 'Reconnect'],
    connect: ['Connect Google Calendar', 'Until then, guests get no invite.', 'Connect Google Calendar'],
    address: ['Say where you meet', `${meeting?.title} is in person, but guests see no address.`, 'Add the address'],
    link: ['Add your meeting link', `Guests can book ${meeting?.title}, but they get no link to join.`, 'Add the link'],
    share: ['Share your link', 'Send it to one person you already know.', 'Share on WhatsApp'],
  }[kind]

  return (
    <section aria-label="Next step" onClick={onPress} className="stagger rounded-2xl border border-gold bg-surface p-5" style={style}>
      <h2 id="h-next" tabIndex={-1} className="font-sans text-[16px] font-semibold break-words outline-none">{title}</h2>
      <p className="mt-1 text-[14.5px] break-words text-muted-foreground">{line}</p>
      <div className="mt-3 flex flex-wrap items-center gap-y-2">
        {withGoogle ? (
          <Button variant="action" disabled={!!google.busy} onClick={async () => { setError(''); setError(await google.connect('calendar')) }}>{google.busy === 'calendar' ? 'Connecting…' : action}</Button>
        ) : kind === 'share' ? (
          <Button variant="action" asChild>
            <a href={shareOnWhatsApp(url)} target="_blank" rel="noopener noreferrer" onClick={() => track('link_shared', { via: 'whatsapp' })} className="text-on-action no-underline"><MessageCircle className="size-4" aria-hidden="true" />{action}</a>
          </Button>
        ) : (
          <Button variant="action" asChild><Link to="/app/meetings" state={{ edit: meeting!.id, field: kind }} className="text-on-action no-underline">{action}</Link></Button>
        )}
        {kind !== 'reconnect' && <Button variant="ghost" className="px-3 text-muted-foreground" onClick={onLater}>Later</Button>}
      </div>
      {error && <p role="alert" className="mt-3 text-[14px] text-danger">{error}</p>}
    </section>
  )
}
