import { useCallback, useEffect, useState } from 'react'
import type { HostAccount } from '@core/model.ts'
import { getStore } from '@/data/store'

/** The signed-in host. `undefined` while loading, `null` when signed out. */
export function useHost() {
  const [host, setHost] = useState<HostAccount | null | undefined>(undefined)
  const reload = useCallback(async () => {
    const h = await getStore().currentHost()
    setHost(h)
    return h
  }, [])
  useEffect(() => {
    let alive = true
    // A failed check (e.g. offline) shows the signed-out state instead of loading forever.
    getStore().currentHost().catch(() => null).then((h) => { if (alive) setHost(h) })
    return () => { alive = false }
  }, [])
  return { host, setHost, reload }
}
