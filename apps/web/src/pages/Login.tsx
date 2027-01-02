import { useState } from 'react'
import { Info } from 'lucide-react'
import { Link, Navigate, useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import { Card, CardContent, CardDescription, CardHeader } from '@/components/ui/card'
import { SiteFooter } from '@/components/layout/SiteFooter'
import { SiteHeader } from '@/components/layout/SiteHeader'
import { getStore } from '@/data/store'
import { useHost } from '@/hooks/useHost'
import { track } from '@/lib/analytics'
import { hostSource } from '@/lib/source'
import { MESSAGES } from '@/data/errors'
import { AvasaraError } from '@core/model.ts'
import { hasSessionHint } from '@/lib/session-hint'
import { PageLoading } from '@/components/layout/PageLoading'
import { GoogleG } from '@/components/brand/GoogleG'
import { WaitPill } from '@/components/auth/WaitPill'
import { SIGNING_IN } from '@/lib/fun'
import { GoogleSignInButton } from '@/components/auth/GoogleSignInButton'
import type { SupabaseStore } from '@/data/supabase-store'

export function Login() {
  const { host } = useHost()
  const navigate = useNavigate()
  const [busy, setBusy] = useState(false)
  const [params] = useSearchParams()
  const [error, setError] = useState(params.get('signin') === 'failed' ? MESSAGES['AVA-1005'] : '')
  const attendee = params.get('next') === 'attending' // came to see meetings they booked, not to host
  const { from } = (useLocation().state ?? {}) as { from?: string } // the host page that asked (HostShell)
  const after = (a: { setupComplete: boolean }) => (attendee ? '/attending' : a.setupComplete ? from ?? '/app' : '/setup')
  const local = getStore().kind === 'local'
  const [hintedIn] = useState(hasSessionHint)
  // Cloud mode with a Google client ID: Google's own button (no redirect via supabase.co). Otherwise, or if
  // Google's script can't load, the redirect sign-in below.
  const clientId = import.meta.env.VITE_GOOGLE_CLIENT_ID?.trim()
  const [googleDown, setGoogleDown] = useState(false)
  const useGoogleButton = !local && !!clientId && !googleDown

  if (host) return <Navigate to={after(host)} replace />
  // Probably signed in already: a calm wait instead of flashing the sign-in form.
  if (host === undefined && hintedIn) return <PageLoading label="Opening your dashboard…" />

  async function signIn() {
    setBusy(true)
    setError('')
    try {
      // Only for analytics: a failed lookup must never block signing in.
      const before = await getStore().currentHost().catch(() => null)
      // Cloud mode leaves for Google here and comes back through finishAuthRedirect (main.tsx), which tracks it.
      const account = await getStore().signIn()
      track('host_signed_in', { new_host: !before && !account.setupComplete, src: hostSource() })
      navigate(after(account), { replace: true })
    } catch (e) {
      setError(e instanceof AvasaraError ? e.message : MESSAGES['AVA-1005'])
      setBusy(false)
    }
  }

  async function signInWithGoogle(credential: string, nonce: string) {
    setBusy(true)
    setError('')
    try {
      const account = await (getStore() as SupabaseStore).signInWithGoogleIdToken(credential, nonce)
      track('host_signed_in', { new_host: !account.setupComplete, src: hostSource() })
      navigate(after(account), { replace: true })
    } catch (e) {
      setError(e instanceof AvasaraError ? e.message : MESSAGES['AVA-1005'])
      setBusy(false)
    }
  }

  return (
    <div className="flex min-h-svh flex-col">
      <SiteHeader />
      <main className="enter mx-auto w-full max-w-md flex-1 px-5 py-16">
        <Card>
          <CardHeader>
            <h1 data-slot="card-title" className="font-heading text-2xl leading-snug font-medium">Sign in</h1>
            <CardDescription>
              {attendee ? 'Use the Google account with the email you booked with.' : 'Use the Google account whose calendar people should book into.'}
            </CardDescription>
          </CardHeader>
          <CardContent>
            {/* Google's branding rules: the G keeps its colours on a neutral button (light: white with a grey edge,
                dark: near-black). https://developers.google.com/identity/branding-guidelines */}
            {!local && clientId && googleDown ? (
              // Google's own button is the only cloud sign-in (Google sees only our domain; no supabase.co redirect).
              <div role="alert" className="rounded-xl border border-line bg-action-tint/60 p-4 text-[14px]">
                <p>Google sign-in couldn't load. If you use an ad or tracker blocker, allow <span className="font-medium">accounts.google.com</span> for this site, then try again.</p>
                <button type="button" onClick={() => setGoogleDown(false)} className="tap mt-3 font-medium text-accent-ink hover:underline">Try again</button>
              </div>
            ) : useGoogleButton && busy ? (
              <WaitPill label="Signing in" lines={SIGNING_IN} />
            ) : useGoogleButton ? (
              <GoogleSignInButton clientId={clientId!} onCredential={signInWithGoogle} onUnavailable={() => setGoogleDown(true)} />
            ) : (
            <button
              type="button" onClick={signIn} disabled={busy || host === undefined} aria-busy={busy}
              className="flex h-12 w-full items-center justify-center gap-3 rounded-full border border-[#747775] bg-white px-4 text-[15px] font-medium text-[#1F1F1F] transition-[background-color,box-shadow] hover:bg-[#F8F8F8] hover:shadow-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-ink active:scale-[0.99] disabled:opacity-60 dark:border-[#8E918F] dark:bg-[#131314] dark:text-[#E3E3E3] dark:hover:bg-[#1E1F20]"
            >
              <span className="grid size-5 place-items-center">
                {busy ? <span className="breathe size-2.5 rounded-full bg-current" /> : <GoogleG className="size-5" />}
              </span>
              {busy ? 'Signing in…' : 'Continue with Google'}
            </button>
            )}
            {error && (
              <p role="alert" className="mt-4 rounded-xl border border-danger/40 bg-danger-tint px-3 py-2.5 text-[14px] text-danger">{error}</p>
            )}
            {!attendee && <p className="mt-4 text-[13px] text-muted-foreground">
              Next, you can connect your calendar so we hide your busy times and send invites.
            </p>}
            <p className="mt-2 text-[13px] text-muted-foreground">
              By continuing you agree to the <Link to="/terms" className="underline underline-offset-2">Terms</Link> and <Link to="/privacy" className="underline underline-offset-2">Privacy Policy</Link>.
            </p>
            {local && (
              <p className="mt-4 flex items-start gap-2 rounded-xl border border-line bg-action-tint/60 p-3 text-[13px]">
                <Info className="mt-0.5 size-4 shrink-0 text-accent-ink" strokeWidth={1.5} aria-hidden="true" />
                Local mode: this creates a test account in this browser only. Real Google sign-in arrives when accounts are connected.
              </p>
            )}
          </CardContent>
        </Card>
      </main>
      <SiteFooter />
    </div>
  )
}
