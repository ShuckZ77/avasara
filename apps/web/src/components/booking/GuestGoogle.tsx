import { useEffect, useState } from 'react'
import { linkInName, nameFromGoogle } from '@core/model.ts'
import { plainText } from '@core/questions.ts'
import { GoogleSignInButton } from '@/components/auth/GoogleSignInButton'
import { Button } from '@/components/ui/button'
import { useGuestStore } from '@/data/guest-store'
import { googleClientId } from '@/hooks/useGoogle'
import { insideAnApp } from '@/lib/google-identity'
import { linkFor } from '@/lib/links'
import { currentSource } from '@/lib/source'

/** Who signed in, as shown on the form. The server reads the name and email from the credential itself. */
export interface GooglePerson { credential: string; name: string; email: string }

/** What the sign-in says, only to show it: nothing is checked here (_shared/google-id.ts does).
 *  https://developers.google.com/identity/gsi/web/reference/js-reference#credential */
function read(credential: string): GooglePerson {
  const bytes = Uint8Array.from(atob(credential.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0))
  const { name, email } = JSON.parse(new TextDecoder().decode(bytes)) as { name?: string; email: string }
  return { credential, email, name: nameFromGoogle(plainText(name ?? ''), email) }
}

/** In place of the details form until the guest has signed in, for meetings that ask for it. */
export function GuestGoogle({ host, slug, onPerson }: { host: { handle: string; first: string }; slug: string; onPerson: (p: GooglePerson) => void }) {
  const { embed } = useGuestStore()
  const [inApp] = useState(insideAnApp)
  const clientId = googleClientId()
  const [down, setDown] = useState(!clientId)
  const [refused, setRefused] = useState('')
  const src = currentSource()
  const link = `${linkFor(host.handle)}?meeting=${slug}${src ? `&src=${src}` : ''}`
  // Google's button is its own frame: tapping it takes the focus away from this page. Only then the way out below is shown,
  // for browsers inside apps that insideAnApp doesn't know, where Google's window refuses.
  const [tapped, setTapped] = useState(false)
  useEffect(() => {
    const away = () => setTapped(true)
    window.addEventListener('blur', away)
    return () => window.removeEventListener('blur', away)
  }, [])
  function signedIn(credential: string) {
    let p: GooglePerson
    try { p = read(credential) } catch { return setDown(true) }
    if (linkInName(p.name)) return setRefused('The name of this Google account has a link in it, so it can’t be used here. Choose another account.')
    onPerson(p)
  }
  return (
    <div className="mt-5 grid gap-4">
      <div className="text-[15px]">
        <p className="font-medium">{host.first} asks guests to sign in with Google.</p>
        <p className="mt-0.5 text-[14px] text-muted-foreground">It proves the email is yours. No account is made.</p>
      </div>
      {embed ? (
        <div className="grid justify-items-start gap-3 text-[14px]">
          <p>To sign in, open this page in a new tab.</p>
          <Button variant="action" asChild className="max-sm:w-full"><a href={link} target="_blank" rel="noopener noreferrer" className="text-on-action no-underline">Open in a new tab</a></Button>
        </div>
      ) : inApp ? (
        <div className="grid justify-items-start gap-3 text-[14px]">
          <p>Google sign-in doesn’t work inside some apps. Open this page in Chrome or Safari.</p>
          <CopyLink link={link} />
        </div>
      ) : down ? (
        <div role="alert" className="grid justify-items-start gap-3 rounded-xl border border-line bg-action-tint/60 p-4 text-[14px]">
          <p>Google sign-in didn’t load. Try again, or open this page in Chrome or Safari.</p>
          {clientId && <Button type="button" variant="outline" onClick={() => setDown(false)}>Try again</Button>}
          <CopyLink link={link} plain />
        </div>
      ) : (
        <>
          <GoogleSignInButton clientId={clientId!} wait={['Getting Google sign-in ready…']} onCredential={signedIn} onUnavailable={() => setDown(true)} />
          {tapped && <div className="text-[14px] text-muted-foreground"><p>Google didn’t let you sign in here? Open this page in Chrome or Safari.</p><CopyLink link={link} plain /></div>}
        </>
      )}
      {refused && <p role="alert" className="text-[14px] text-danger">{refused}</p>}
    </div>
  )
}

/** Apps may forbid both copying and dialogs: then the link itself is shown, to copy by hand. */
function CopyLink({ link, plain }: { link: string; plain?: boolean }) {
  const [done, setDone] = useState<'copied' | 'by hand'>()
  const copy = async () => { try { await navigator.clipboard.writeText(link); setDone('copied') } catch { setDone('by hand') } }
  const label = done === 'copied' ? 'Copied' : 'Copy link'
  return (
    <>
      {/* Not a submit button: this sits inside the booking form. */}
      {plain ? <button type="button" onClick={copy} className="tap font-medium text-accent-ink hover:underline">{label}</button>
        : <Button type="button" variant="action" className="max-sm:w-full" onClick={copy}>{label}</Button>}
      {done === 'by hand' && <p role="status" className="wrap-anywhere select-all text-ink">{link}</p>}
    </>
  )
}
