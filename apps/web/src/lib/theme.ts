import { useSyncExternalStore } from 'react'

/** The user's choice. "system" follows the device setting. */
export type ThemePref = 'light' | 'dark' | 'system'

const KEY = 'avasara-theme'
const listeners = new Set<() => void>()
// https://developer.mozilla.org/docs/Web/API/Window/matchMedia
const media = () => window.matchMedia('(prefers-color-scheme: dark)')

export function getThemePref(): ThemePref {
  try {
    const v = localStorage.getItem(KEY)
    return v === 'light' || v === 'dark' ? v : 'system'
  } catch {
    return 'system'
  }
}

export function isDark(pref: ThemePref = getThemePref()): boolean {
  return pref === 'dark' || (pref === 'system' && media().matches)
}

/** Put the right class on <html>. Mirrors the inline script in index.html. */
export function applyTheme(pref: ThemePref = getThemePref()): void {
  const dark = isDark(pref)
  document.documentElement.classList.toggle('dark', dark)
  document.querySelector<HTMLMetaElement>('meta[name="theme-color"]')?.setAttribute('content', dark ? '#16100F' : '#FFF8EE')
}

export function setThemePref(pref: ThemePref): void {
  try {
    if (pref === 'system') localStorage.removeItem(KEY)
    else localStorage.setItem(KEY, pref)
  } catch {
    /* storage blocked: still apply for this visit */
  }
  crossFade(() => applyTheme(pref))
  listeners.forEach((l) => l())
}

/** Briefly animate colours while the theme flips (only when the person switches; never on load). */
function crossFade(change: () => void): void {
  const root = document.documentElement
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return change()
  root.classList.add('theme-fade')
  change()
  window.setTimeout(() => root.classList.remove('theme-fade'), 300)
}

function subscribe(cb: () => void) {
  listeners.add(cb)
  return () => {
    listeners.delete(cb)
  }
}

let started = false
/**
 * Call once at startup (main.tsx). Keeps the page in sync on every route, even without a ThemeToggle:
 * follows the device when the choice is System, and follows other tabs that change the choice.
 */
export function startThemeSync(): void {
  if (started) return
  started = true
  applyTheme()
  media().addEventListener('change', () => {
    if (getThemePref() === 'system') applyTheme('system')
    listeners.forEach((l) => l())
  })
  window.addEventListener('storage', (e) => {
    if (e.key === KEY) {
      applyTheme()
      listeners.forEach((l) => l())
    }
  })
}

/** Current preference and whether dark is showing. */
export function useTheme(): { pref: ThemePref; dark: boolean } {
  const pref = useSyncExternalStore(subscribe, getThemePref, () => 'system' as ThemePref)
  const dark = useSyncExternalStore(subscribe, () => isDark(), () => false)
  return { pref, dark }
}
