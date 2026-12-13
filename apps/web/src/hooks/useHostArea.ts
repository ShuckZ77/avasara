import { createContext, useContext } from 'react'
import type { HostAccount } from '@core/model.ts'

export interface HostCtx {
  host: HostAccount
  setHost: (h: HostAccount) => void
}
export const HostAreaContext = createContext<HostCtx | null>(null)

/** The signed-in host for pages inside the host area (HostShell provides it). */
export function useHostArea(): HostCtx {
  const c = useContext(HostAreaContext)
  if (!c) throw new Error('useHostArea outside HostShell')
  return c
}
