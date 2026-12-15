// Cloudflare Turnstile: a quiet "are you human?" check on the booking form, instead of a puzzle.
// Cloud builds with a site key only; never in the demo. The script loads when a guest reaches the details step.
// The SERVER decides (supabase/functions/_shared/guard.ts); this only fetches a one-time pass, valid for 5 minutes.
// https://developers.cloudflare.com/turnstile/get-started/client-side-rendering/
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { isDark } from './theme'

/** Must be this exact address: Cloudflare doesn't allow copies. */
const SRC = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit'

interface Turnstile {
  render(el: HTMLElement, o: {
    sitekey: string; action: string; appearance: 'interaction-only'; size: 'flexible' | 'compact'; theme: 'light' | 'dark'
    callback(token: string): void; 'expired-callback'(): void; 'error-callback'(): boolean
    'before-interactive-callback'(): void; 'after-interactive-callback'(): void
  }): string
  reset(id: string): void
  remove(id: string): void
}
declare global { interface Window { turnstile?: Turnstile } }

/** The public site key, or undefined when the check is off. */
export const botCheckKey = (env: ImportMetaEnv = import.meta.env) =>
  (env.VITE_DATA_STORE === 'supabase' && env.VITE_TURNSTILE_SITE_KEY?.trim()) || undefined

let loading: Promise<Turnstile> | null = null
function load(): Promise<Turnstile> {
  if (window.turnstile) return Promise.resolve(window.turnstile)
  loading ??= new Promise<Turnstile>((resolve, reject) => {
    const s = document.createElement('script')
    s.src = SRC
    s.async = true
    s.onload = () => (window.turnstile ? resolve(window.turnstile) : reject(new Error('Turnstile unavailable')))
    s.onerror = () => { s.remove(); reject(new Error('Turnstile blocked')) }
    document.head.appendChild(s)
  }).catch((e) => { loading = null; throw e })
  return loading
}

export type BotPass = { token?: string; needsClick?: boolean }

/**
 * Put `box` on an empty div above the submit button. `pass()` gives the one-time token, waiting briefly if it isn't
 * ready; `needsClick` means Cloudflare is showing the guest a box to tick first. With no token (script blocked) the
 * form still sends, and the server answers with a clear message.
 */
export function useBotCheck(siteKey: string | undefined, waitMs = 10_000) {
  const [el, setEl] = useState<HTMLDivElement | null>(null)
  const [visible, setVisible] = useState(false)
  const s = useRef({ token: undefined as string | undefined, interactive: false, failed: false, id: undefined as string | undefined, waiting: new Set<() => void>() })

  useEffect(() => {
    if (!siteKey || !el) return
    const st = s.current
    let gone = false
    const set = (patch: Partial<typeof st>) => {
      Object.assign(st, patch)
      setVisible(st.interactive)
      for (const wake of st.waiting) wake()
    }
    set({ token: undefined, interactive: false, failed: false })
    load().then((t) => {
      if (gone) return
      st.id = t.render(el, {
        sitekey: siteKey, action: 'book', appearance: 'interaction-only', theme: isDark() ? 'dark' : 'light',
        size: el.clientWidth < 300 ? 'compact' : 'flexible', // "flexible" needs 300 px; small phones have less
        callback: (token) => set({ token, interactive: false, failed: false }),
        'expired-callback': () => set({ token: undefined }), // a fresh one is fetched automatically
        'error-callback': () => { set({ failed: true }); return true }, // Turnstile keeps retrying by itself
        'before-interactive-callback': () => set({ interactive: true }),
        'after-interactive-callback': () => set({ interactive: false }),
      })
    }).catch(() => { if (!gone) set({ failed: true }) })
    return () => {
      gone = true
      if (st.id) window.turnstile?.remove(st.id)
      st.id = undefined
    }
  }, [siteKey, el])

  const pass = useCallback((): Promise<BotPass> => {
    const st = s.current
    const now = (): BotPass | null => (!siteKey ? {} : st.token ? { token: st.token } : st.interactive ? { needsClick: true } : st.failed ? {} : null)
    const ready = now()
    if (ready) return Promise.resolve(ready)
    return new Promise((resolve) => {
      const done = (r: BotPass) => { clearTimeout(timer); st.waiting.delete(wake); resolve(r) }
      const wake = () => { const r = now(); if (r) done(r) }
      const timer = setTimeout(() => done({}), waitMs)
      st.waiting.add(wake)
    })
  }, [siteKey, waitMs])

  /** Each token works once: get a new one before another try. */
  const renew = useCallback(() => {
    const st = s.current
    st.token = undefined
    st.failed = false
    if (st.id) window.turnstile?.reset(st.id)
  }, [])

  return useMemo(() => ({ box: setEl, visible, pass, renew }), [visible, pass, renew])
}
