import { GoogleG } from '@/components/brand/GoogleG'
import { useRotatingLine } from '@/lib/fun'

/** Stands where the Google button will be: same size and shape, a soft sheen passing by, and a line of small talk.
 *  Deliberately doesn't say "Continue with Google": it can't be pressed yet. `label` is what screen readers hear. */
export function WaitPill({ label, lines }: { label: string; lines: string[] }) {
  const line = useRotatingLine(lines, 1900)
  return (
    <div role="status" className="sheen-wait flex h-11 w-full items-center justify-center gap-2.5 rounded-full border border-line-strong bg-surface px-4 text-[14px] text-muted-foreground">
      <GoogleG className="size-[18px] shrink-0" />
      <span className="sr-only">{label}</span>
      <span key={line} aria-hidden="true" className="count-in truncate">{line}</span>
    </div>
  )
}
