import { useEffect, useRef, useState } from 'react'
import { loadGoogleIdentity, makeNonce } from '@/lib/google-identity'
import { WaitPill } from '@/components/auth/WaitPill'
import { GOOGLE_WAIT } from '@/lib/fun'
import { useTheme } from '@/lib/theme'

/** Google's own "Continue with Google" button (rendered by Google, so it always meets their branding rules).
 *  The ID token comes back to this page; `onCredential` gets it with the raw nonce for Supabase.
 *  If Google's script is blocked or slow, `onUnavailable` lets the page fall back to the redirect sign-in. */
export function GoogleSignInButton({ clientId, onCredential, onUnavailable, wait = GOOGLE_WAIT }: {
  clientId: string
  onCredential: (credential: string, nonce: string) => void
  onUnavailable: () => void
  /** What to read while Google gets ready: no jokes on a real booking page. */
  wait?: string[]
}) {
  const box = useRef<HTMLDivElement>(null)
  const { dark } = useTheme()
  const [ready, setReady] = useState(false)
  const [settled, setSettled] = useState(false) // a moment after ready: the waiting pill has faded out
  useEffect(() => {
    if (!ready) return
    const t = window.setTimeout(() => setSettled(true), 350)
    return () => window.clearTimeout(t)
  }, [ready])
  // Latest callbacks for Google's (long-lived) callback, updated after each render.
  const latest = useRef({ onCredential, onUnavailable })
  useEffect(() => { latest.current = { onCredential, onUnavailable } })

  useEffect(() => {
    let alive = true
    ;(async () => {
      try {
        const [gsi, nonce] = await Promise.all([loadGoogleIdentity(), makeNonce()])
        if (!alive || !box.current) return
        // https://developers.google.com/identity/gsi/web/reference/js-reference
        gsi.initialize({
          client_id: clientId,
          nonce: nonce.hashed,
          use_fedcm_for_prompt: true, // Chrome's privacy-friendly sign-in (third-party-cookie phase-out)
          callback: (r) => latest.current.onCredential(r.credential, nonce.raw),
        })
        box.current.innerHTML = ''
        gsi.renderButton(box.current, {
          type: 'standard', theme: dark ? 'filled_black' : 'outline', size: 'large', shape: 'pill',
          text: 'continue_with', logo_alignment: 'center', width: Math.min(400, box.current.clientWidth || 320),
        })
        // Google first shows "Continue with Google", then personalises it ("Continue as <name>") about a second
        // later; there is no option to turn that off. Keep our placeholder until it has settled, then fade in once.
        const frame = box.current.querySelector('iframe')
        const settle = () => window.setTimeout(() => { if (alive) setReady(true) }, 900)
        if (frame) frame.addEventListener('load', settle, { once: true })
        else settle()
        window.setTimeout(() => { if (alive) setReady(true) }, 3500) // never hide it for long
      } catch {
        if (alive) latest.current.onUnavailable()
      }
    })()
    return () => { alive = false }
  }, [clientId, dark])

  // Same height as Google's large button, so nothing jumps when it appears.
  return (
    <div className="relative h-11">
      <div className={`absolute inset-0 transition-opacity duration-300 ${ready ? 'pointer-events-none opacity-0' : ''}`}>{!settled && <WaitPill label="Loading Google sign-in" lines={wait} />}</div>
      {/* Google's button is an embedded frame with a light colour scheme. If its container is dark, browsers paint the
          frame's background white (a box behind the button in dark mode). Matching the scheme keeps it transparent.
          https://developer.mozilla.org/docs/Web/CSS/color-scheme */}
      <div ref={box} className={`flex justify-center [color-scheme:light] transition-opacity duration-300 ${ready ? 'opacity-100' : 'opacity-0'}`} aria-label="Continue with Google" />
    </div>
  )
}
