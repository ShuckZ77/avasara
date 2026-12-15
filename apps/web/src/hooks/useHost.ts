import { useCallback, useEffect, useState } from 'react'
import type { HostAccount } from '@core/model.ts'
import { messageOf } from '@/data/errors'
import { getStore } from '@/data/store'

/** The signed-in host. `undefined` while loading, `null` when signed out. `error`: we couldn't check (offline, server
 *  trouble), which is not the same as signed out; host is null then too. */
export function useHost() {
  const [host, setHost] = useState<HostAccount | null | undefined>(undefined)
  const [error, setError] = useState('')
  const [attempt, setAttempt] = useState(0)
  const retry = useCallback(() => { setHost(undefined); setError(''); setAttempt((n) => n + 1) }, [])
  useEffect(() => {
    let alive = true
    getStore().currentHost().then(
      (h) => { if (alive) setHost(h) },
      (e) => { if (alive) { setError(messageOf(e)); setHost(null) } },
    )
    return () => { alive = false }
  }, [attempt])
  return { host, setHost, error, retry }
}
