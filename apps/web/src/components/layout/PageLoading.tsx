import { LogoMark } from '@/components/brand/Logo'

/** Calm full-page wait (no spinners, design.md): the mark breathes, one line says what is happening. */
export function PageLoading({ label }: { label: string }) {
  return (
    <div role="status" aria-live="polite" className="enter flex min-h-svh flex-col items-center justify-center gap-4 px-5 text-center">
      <LogoMark className="breathe size-12 rounded-xl text-2xl" />
      <p className="text-[15px] text-muted-foreground">{label}</p>
    </div>
  )
}
