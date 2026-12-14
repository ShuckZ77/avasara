// Instant, library-free guess: does this browser hold a host session? Used only for presentation (the header
// says "Dashboard" instead of "Sign in"; the login page shows "Opening your dashboard…" instead of the form).
// Access is always decided by the real check (HostShell / currentHost), never by this hint.
// Cloud: supabase-js keeps the session in localStorage as sb-<project-ref>-auth-token.
// https://supabase.com/docs/reference/javascript/initializing  ·  Local demo: 'avasara-session'.
export function hasSessionHint(storage: Pick<Storage, 'getItem'> = window.localStorage): boolean {
  try {
    if (import.meta.env.VITE_DATA_STORE === 'supabase') {
      const ref = new URL(import.meta.env.VITE_SUPABASE_URL ?? '').hostname.split('.')[0]
      return !!ref && !!storage.getItem(`sb-${ref}-auth-token`)
    }
    return !!storage.getItem('avasara-session')
  } catch {
    return false
  }
}
