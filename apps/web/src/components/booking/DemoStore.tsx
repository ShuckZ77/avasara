import type { ReactNode } from 'react'
import { demoStore, GuestStoreContext } from '@/data/guest-store'

/** Wraps the demo pages: sample data in this browser, links under /demo. */
export function DemoStore({ children }: { children: ReactNode }) {
  return <GuestStoreContext.Provider value={{ store: demoStore(), base: '/demo' }}>{children}</GuestStoreContext.Provider>
}
