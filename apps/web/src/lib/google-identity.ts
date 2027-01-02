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
interface CodeClient { requestCode(): void }
interface GoogleOAuth2 {
  initCodeClient(opts: {
    client_id: string; scope: string; ux_mode: 'popup'; select_account?: boolean; login_hint?: string; include_granted_scopes?: boolean
    callback: (r: { code?: string; error?: string }) => void
    error_callback?: (e: { type: string }) => void
  }): CodeClient
}
declare global { interface Window { google?: { accounts: { id: GoogleId; oauth2: GoogleOAuth2 } } } }

/** Google's consent popup for calendar access; resolves with a one-time code for our server (never a token).
 *  https://developers.google.com/identity/oauth2/web/guides/use-code-model */
/** Every connect also asks for the address (openid email, no review): the card shows which account is connected, and in
 *  Avasara calendar mode the host is added to each booking by that address so the booking also shows on their main calendar. */
/** Only files Avasara creates in the host's Drive (non-sensitive). */
export const SHEET_SCOPES = 'openid email https://www.googleapis.com/auth/drive.file'
/** The calendar: busy times + a calendar the app creates, called "Avasara" (both non-sensitive, so no Google review and no
 *  warning screen). Must match the server's APP_CALENDAR_SCOPES. https://developers.google.com/workspace/calendar/api/auth */
export const APP_CALENDAR_SCOPES = 'openid email https://www.googleapis.com/auth/calendar.freebusy https://www.googleapis.com/auth/calendar.app.created'
/** Only to show the names of the host's calendars once (server: CALENDAR_LIST_SCOPE). The server doesn't keep it. */
export const CALENDAR_LIST_SCOPES = 'openid email https://www.googleapis.com/auth/calendar.calendarlist.readonly'
/** Everything a host with these features on needs, and nothing more (openid email once). */
export const scopesFor = (features: { calendar: boolean; sheet: boolean }) =>
  [...new Set(['openid', 'email', ...(features.calendar ? APP_CALENDAR_SCOPES.split(' ') : []), ...(features.sheet ? SHEET_SCOPES.split(' ') : [])])].join(' ')

/** `keepEarlier` false (the default): the key covers only `scope`, not everything granted before. Asking with true bundles
 *  old grants in (for example the earlier events.owned or gmail.send), and Google then shows its unverified-app screen
 *  (found in the 0.2 test, 30 Dec 2026). https://developers.google.com/identity/oauth2/web/reference/js-reference (include_granted_scopes)
 *  `account`: the address Google should offer first (login_hint). */
export async function requestCalendarCode(clientId: string, scope: string = APP_CALENDAR_SCOPES, keepEarlier = false, account?: string): Promise<string> {
  await loadGoogleIdentity()
  const oauth2 = window.google?.accounts?.oauth2
  if (!oauth2) throw new Error('Google sign-in unavailable')
  return new Promise<string>((resolve, reject) => {
    oauth2.initCodeClient({
      client_id: clientId, scope, ux_mode: 'popup', include_granted_scopes: keepEarlier, // true keeps earlier permissions
      ...(account ? { login_hint: account } : {}),
      callback: (r) => (r.code ? resolve(r.code) : reject(new Error(r.error ?? 'no code'))),
      error_callback: (e) => reject(new Error(e.type)), // popup_closed, popup_failed_to_open
    }).requestCode()
  })
}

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

/** A browser inside another app, where Google does not allow signing in. iPhone and iPad apps leave "Safari" out (an iPad
 *  calls itself a Mac), and so does a page opened from the Home Screen, which is not one. https://developers.google.com/identity/gsi/web/guides/supported-browsers */
export const insideAnApp = (ua = navigator.userAgent, home = (navigator as { standalone?: boolean }).standalone === true) =>
  /; wv\)|FBAN|FBAV|Instagram/.test(ua) || (/(iPhone|iPad|iPod|Macintosh).*AppleWebKit/.test(ua) && !/Safari\//.test(ua) && !home)

/** One-time nonce: Google gets the SHA-256 (hex), Supabase gets the raw value and checks they match (anti-replay). */
export async function makeNonce(): Promise<{ raw: string; hashed: string }> {
  const raw = btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(32))))
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(raw))
  return { raw, hashed: Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('') }
}
