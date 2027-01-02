import { useEffect, useState } from 'react'
import { cn } from '@/lib/utils'

/** Under a loading placeholder: after 5 seconds, says why nothing has appeared yet. Keep it outside the pulsing blocks. */
export function StillLoading({ className }: { className?: string }) {
  const [slow, setSlow] = useState(false)
  useEffect(() => {
    const id = setTimeout(() => setSlow(true), 5_000)
    return () => clearTimeout(id)
  }, [])
  return <p role="status" className={cn('text-center text-[14px] text-muted-foreground', className)}>{slow && 'Still loading. Your connection looks slow.'}</p>
}
