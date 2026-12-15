// Which store a guest page uses. Real links (/u/<handle>, /b/<id>/<token>) use the configured store (cloud in
// production). The demo (/demo, /demo/b/...) ALWAYS runs on sample data in the visitor's own browser, so the
// landing page's "See a booking page" works in every mode and never touches real data.
import { createContext, useContext } from 'react'
import { LocalStore } from './local-store'
import { getStore, type DataStore } from './store'
import { managePath } from '@/lib/routing'

/** Sample host shown by the demo (lib/sample-host.ts). */
export const DEMO_HANDLE = 'priya'

export interface GuestStore {
  store: DataStore
  /** Where this flow's pages live: '' for real links, '/demo' for the demo. */
  base: string
  /** Shown inside another website (pages/Embed.tsx): links open in a new tab. */
  embed?: boolean
  /** Opened from the person's account ("I'm attending"), not from a private link. */
  signedIn?: boolean
}

export const GuestStoreContext = createContext<GuestStore | null>(null)

let demo: DataStore | null = null
/** The demo store: the app's own store in local mode, otherwise a separate local one created on first use. */
export function demoStore(): DataStore {
  const s = getStore()
  return s.kind === 'local' ? s : (demo ??= new LocalStore())
}

export function useGuestStore(): GuestStore {
  return useContext(GuestStoreContext) ?? { store: getStore(), base: '' }
}

/** In-app paths for a guest flow. */
export const guestPaths = (base: string) => ({
  host: (handle: string) => (base ? base : `/u/${handle}`),
  manage: (id: string, token: string) => managePath(base, id, token),
})
