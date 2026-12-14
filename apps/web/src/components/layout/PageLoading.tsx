import { useEffect, useState } from 'react'
import { LogoMark } from '@/components/brand/Logo'

/** When a loading screen last disappeared: the next one, if it follows straight after, shows at once (no blink). */
let lastLoadingEnded = 0

/** Calm full-page wait (no spinners, design.md). Invisible for the first 200 ms so quick loads never flash, then
 *  fades in. If it directly follows another loading screen (sign-in -> dashboard), it appears at once instead. */
export function PageLoading({ label }: { label: string }) {
  const [continued] = useState(() => Date.now() - lastLoadingEnded < 400)
  useEffect(() => () => { lastLoadingEnded = Date.now() }, [])
  return (
    <div role="status" aria-live="polite" className={`${continued ? '' : 'loading-in '}flex min-h-svh flex-col items-center justify-center gap-4 px-5 text-center`}>
      <LogoMark className="breathe size-12 rounded-xl text-2xl" />
      <p className="text-[15px] text-muted-foreground">{label}</p>
    </div>
  )
}
