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
    getStore().currentHost().then((h) => { if (alive) setHost(h) })
    return () => { alive = false }
  }, [])
  return { host, setHost, reload }
}
