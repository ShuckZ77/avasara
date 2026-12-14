import { cn } from '@/lib/utils'

/** The Avasara mark: the owner's final logo (gold अ with the saffron moment dot on the maroon calendar tile).
 *  Source: assets/brand/avasara-logo-source.png; 128 px PNG with transparent rounded corners (sharp up to 64 px on
 *  2x screens). Sized by className like before (default 36 px). */
export function LogoMark({ className }: { className?: string }) {
  return (
    <img
      src={`${import.meta.env.BASE_URL}brand/avasara-mark-128.png`}
      alt="" aria-hidden="true" width={36} height={36} decoding="async"
      className={cn('inline-block size-9 shrink-0 rounded-[10px] object-cover select-none', className)}
      draggable={false}
    />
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
