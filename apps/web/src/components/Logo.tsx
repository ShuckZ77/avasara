import { cn } from '@/lib/utils'

/** The Avasara mark. The saffron-to-rose gradient is allowed here and nowhere else (docs/design.md). */
export function LogoMark({ className }: { className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        'inline-grid size-9 place-items-center rounded-[10px] text-[19px] leading-none text-white',
        'bg-[linear-gradient(140deg,#FF8A3D,#E0457B)] font-[Tiro_Devanagari_Hindi,serif]',
        className,
      )}
    >
      अ
    </span>
  )
}

export function Logo() {
  return (
    <span className="inline-flex items-center gap-2.5">
      <LogoMark />
      <span className="font-heading text-xl font-semibold tracking-tight">Avasara</span>
    </span>
  )
}
