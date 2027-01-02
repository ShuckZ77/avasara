// Google sends the host back to /avasara/?code=... (PKCE). Finish sign-in BEFORE the router starts (the
// Supabase client exchanges the code when it is created), then continue at #/login, which forwards to
// /app or /setup. A failed or cancelled sign-in lands on #/login?signin=failed with a clear message.
// The data layer is imported only on that return trip, so normal page loads don't pay for it.
// https://supabase.com/docs/guides/auth/sessions/pkce-flow
import { track } from './analytics'
import { appUrl } from './routing'
import { hostSource } from './source'

export async function finishAuthRedirect(loc: Location = window.location, hist: History = window.history): Promise<void> {
  const q = new URLSearchParams(loc.search)
  if (!q.has('code') && !q.has('error')) return
  let ok = false
  const { getStore } = await import('@/data/store')
  if (!q.has('error') && getStore().kind === 'supabase') {
    const host = await getStore().currentHost().catch(() => null)
    ok = !!host
    if (host) {
      track('host_signed_in', { new_host: !host.setupComplete, src: hostSource() })
    }
  }
  // Drop ?code= from the address bar and history either way (it is single-use, but never leave it lying around).
  hist.replaceState(null, '', appUrl(`/login${ok ? '' : '?signin=failed'}`, ''))
}
