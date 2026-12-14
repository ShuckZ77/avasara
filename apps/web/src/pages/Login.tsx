import { useState } from 'react'
import { Info } from 'lucide-react'
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router-dom'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { SiteFooter } from '@/components/layout/SiteFooter'
import { SiteHeader } from '@/components/layout/SiteHeader'
import { getStore } from '@/data/store'
import { useHost } from '@/hooks/useHost'
import { track } from '@/lib/analytics'
import { MESSAGES } from '@/data/errors'
import { AvasaraError } from '@core/model.ts'
import { hasSessionHint } from '@/lib/session-hint'
import { PageLoading } from '@/components/layout/PageLoading'

export function Login() {
  const { host } = useHost()
  const navigate = useNavigate()
  const [busy, setBusy] = useState(false)
  const [params] = useSearchParams()
  const [error, setError] = useState(params.get('signin') === 'failed' ? MESSAGES['AVA-1005'] : '')
  const local = getStore().kind === 'local'
  const [hintedIn] = useState(hasSessionHint)

  if (host) return <Navigate to={host.setupComplete ? '/app' : '/setup'} replace />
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
      track('host_signed_in', { new_host: !before && !account.setupComplete })
      navigate(account.setupComplete ? '/app' : '/setup', { replace: true })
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
            <CardTitle className="font-heading text-2xl">Sign in</CardTitle>
            <CardDescription>
              Use the Google account whose calendar people should book into.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Button className="w-full" size="lg" onClick={signIn} disabled={busy || host === undefined} aria-busy={busy}>
              {busy ? 'Signing in…' : 'Continue with Google'}
            </Button>
            {error && (
              <p role="alert" className="mt-4 rounded-xl border border-danger/40 bg-danger-tint px-3 py-2.5 text-[14px] text-danger">{error}</p>
            )}
            <p className="mt-4 text-[13px] text-muted-foreground">
              We only check when you are busy and add the meetings people book.
            </p>
            <p className="mt-2 text-[13px] text-muted-foreground">
              By continuing you agree to the <Link to="/terms">Terms</Link> and <Link to="/privacy">Privacy Policy</Link>.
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
