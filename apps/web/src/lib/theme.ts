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
  applyTheme(pref)
  listeners.forEach((l) => l())
}

function subscribe(cb: () => void) {
  listeners.add(cb)
  // When following the system, react to the device switching light/dark.
  const mq = media()
  const onChange = () => {
    if (getThemePref() === 'system') applyTheme('system')
    cb()
  }
  mq.addEventListener('change', onChange)
  return () => {
    listeners.delete(cb)
    mq.removeEventListener('change', onChange)
  }
}

/** Current preference and whether dark is showing. */
export function useTheme(): { pref: ThemePref; dark: boolean } {
  const pref = useSyncExternalStore(subscribe, getThemePref, () => 'system' as ThemePref)
  const dark = useSyncExternalStore(subscribe, () => isDark(), () => false)
  return { pref, dark }
}
