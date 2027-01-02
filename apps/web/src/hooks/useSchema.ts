import { useEffect, useState } from 'react'
import { getStore } from '@/data/store'

/** Which database file was run last, to hide settings it can't save yet. `undefined`: not known (so: hidden). */
export function useSchema(): number | undefined {
  const [schema, setSchema] = useState<number>()
  useEffect(() => {
    let alive = true
    getStore().schema().then((n) => { if (alive) setSchema(n) }, () => {})
    return () => { alive = false }
  }, [])
  return schema
}
