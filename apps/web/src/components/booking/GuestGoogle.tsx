import { useState } from 'react'
import { linkInName, nameFromGoogle } from '@core/model.ts'
import { plainText } from '@core/questions.ts'
import { GoogleSignInButton } from '@/components/auth/GoogleSignInButton'
import { Button } from '@/components/ui/button'
import { useGuestStore } from '@/data/guest-store'
import { googleClientId } from '@/hooks/useGoogle'
import { insideAnApp } from '@/lib/google-identity'
import { linkFor } from '@/lib/links'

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
  const [copied, setCopied] = useState(false)
  const [refused, setRefused] = useState('')
  const link = `${linkFor(host.handle)}?meeting=${slug}`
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
          <Button variant="action" className="max-sm:w-full" onClick={async () => { try { await navigator.clipboard.writeText(link); setCopied(true) } catch { window.prompt('Copy this link:', link) } }}>{copied ? 'Copied' : 'Copy link'}</Button>
        </div>
      ) : down ? (
        <div role="alert" className="grid justify-items-start gap-3 rounded-xl border border-line bg-action-tint/60 p-4 text-[14px]">
          <p>Google sign-in didn’t load. Try again, or open this page in Chrome or Safari.</p>
          {clientId && <Button type="button" variant="outline" onClick={() => setDown(false)}>Try again</Button>}
        </div>
      ) : (
        <GoogleSignInButton clientId={clientId!} wait={['Getting Google sign-in ready…']} onCredential={signedIn} onUnavailable={() => setDown(true)} />
      )}
      {refused && <p role="alert" className="text-[14px] text-danger">{refused}</p>}
    </div>
  )
}
