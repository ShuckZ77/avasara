// Google's own sign-in button (Google Identity Services). The result comes straight back to our page; no
// redirect through supabase.co, so Google sees only our site (like the owner's approved sheetbookmark app).
// Docs: https://developers.google.com/identity/gsi/web/guides/overview
//       https://supabase.com/docs/guides/auth/social-login/auth-google (signInWithIdToken + nonce)
const GSI_SRC = 'https://accounts.google.com/gsi/client'

export interface GoogleCredential { credential: string }
interface GoogleId {
  initialize(opts: { client_id: string; callback: (r: GoogleCredential) => void; nonce: string; use_fedcm_for_prompt?: boolean; ux_mode?: 'popup' }): void
  renderButton(el: HTMLElement, opts: Record<string, string | number>): void
}
declare global { interface Window { google?: { accounts: { id: GoogleId } } } }

let loading: Promise<GoogleId> | null = null

/** Loads Google's script once (only on the sign-in page). Rejects if blocked or slow, so the page can fall back. */
export function loadGoogleIdentity(timeoutMs = 8000): Promise<GoogleId> {
  loading ??= new Promise<GoogleId>((resolve, reject) => {
    if (window.google?.accounts?.id) return resolve(window.google.accounts.id)
    const s = document.createElement('script')
    s.src = GSI_SRC; s.async = true
    const timer = setTimeout(() => reject(new Error('Google sign-in timed out')), timeoutMs)
    s.onload = () => {
      clearTimeout(timer)
      if (window.google?.accounts?.id) resolve(window.google.accounts.id)
      else reject(new Error('Google sign-in unavailable'))
    }
    s.onerror = () => { clearTimeout(timer); reject(new Error('Google sign-in blocked')) }
    document.head.appendChild(s)
  }).catch((e) => { loading = null; throw e })
  return loading
}

/** One-time nonce: Google gets the SHA-256 (hex), Supabase gets the raw value and checks they match (anti-replay). */
export async function makeNonce(): Promise<{ raw: string; hashed: string }> {
  const raw = btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(32))))
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(raw))
  return { raw, hashed: Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('') }
}
