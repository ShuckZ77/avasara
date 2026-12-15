// Short-lived Google access tokens, kept in this server's memory only (never in the database), so a busy booking page
// doesn't ask Google for a new one on every view. Google's last an hour; we reuse one for 45 minutes.
// https://developers.google.com/identity/protocols/oauth2/web-server#offline
export function tokenCache(now: () => number = Date.now, ttlMs = 45 * 60_000, max = 500) {
  const kept = new Map<string, { token: Promise<string>; until: number }>()
  return {
    /** `key`: the stored (encrypted) grant, so reconnecting Google starts fresh. Simultaneous callers share one request. */
    get(key: string, make: () => Promise<string>): Promise<string> {
      const hit = kept.get(key)
      if (hit && hit.until > now()) return hit.token
      const token = make()
      kept.delete(key)
      kept.set(key, { token, until: now() + ttlMs })
      if (kept.size > max) kept.delete(kept.keys().next().value!)
      token.catch(() => { if (kept.get(key)?.token === token) kept.delete(key) }) // never remember a failure
      return token
    },
    drop(key: string) { kept.delete(key) },
  }
}
