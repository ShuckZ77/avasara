import { cloneElement, useEffect, useId, useLayoutEffect, useRef, useState, type ReactElement } from 'react'
import { createPortal } from 'react-dom'
import { cn } from '@/lib/utils'

/**
 * A short hint on hover or keyboard focus: what a button does. Never the only explanation: phones have no hover, so the
 * button also needs visible words (or an aria-label and an obvious icon). Works on disabled buttons too, to say why.
 * Escape hides it; moving onto the hint keeps it (https://www.w3.org/WAI/WCAG22/Understanding/content-on-hover-or-focus).
 */
export function Tip({ text, children, className }: { text: string; children: ReactElement<{ 'aria-describedby'?: string }>; className?: string }) {
  const id = useId()
  const wrap = useRef<HTMLSpanElement>(null)
  const box = useRef<HTMLSpanElement>(null)
  const timer = useRef(0)
  const [open, setOpen] = useState(false)
  const [at, setAt] = useState<{ left: number; top: number } | null>(null)

  const soon = (show: boolean, ms: number) => {
    window.clearTimeout(timer.current)
    timer.current = window.setTimeout(() => setOpen(show), ms)
  }
  useEffect(() => () => window.clearTimeout(timer.current), [])

  // Above the button, or below when there is no room; always inside the screen.
  useLayoutEffect(() => {
    if (!open || !wrap.current || !box.current) return
    const b = wrap.current.getBoundingClientRect()
    const t = box.current.getBoundingClientRect()
    const left = Math.max(8, Math.min(b.left + b.width / 2 - t.width / 2, window.innerWidth - t.width - 8))
    setAt({ left, top: b.top - t.height - 6 < 8 ? b.bottom + 6 : b.top - t.height - 6 })
  }, [open, text])
  useEffect(() => {
    if (!open) return
    const hide = () => setOpen(false)
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') hide() }
    window.addEventListener('scroll', hide, true)
    window.addEventListener('keydown', key)
    return () => { window.removeEventListener('scroll', hide, true); window.removeEventListener('keydown', key) }
  }, [open])

  return (
    <span
      ref={wrap}
      className={cn('inline-flex', className)}
      onPointerEnter={(e) => { if (e.pointerType === 'mouse') soon(true, 350) }}
      onPointerLeave={() => soon(false, 120)}
      onPointerDown={() => soon(false, 0)}
      onFocus={(e) => { if (e.target.matches(':focus-visible')) soon(true, 0) }}
      onBlur={() => soon(false, 0)}
    >
      {cloneElement(children, { 'aria-describedby': open ? id : undefined })}
      {open && createPortal(
        <span
          ref={box} id={id} role="tooltip"
          onPointerEnter={() => soon(true, 0)} onPointerLeave={() => soon(false, 120)}
          className="loading-in [animation-delay:0ms] [animation-duration:120ms] pointer-events-auto fixed z-50 max-w-60 rounded-lg bg-ink px-2.5 py-1.5 text-[13px] leading-snug text-paper shadow-md"
          style={at ? { left: at.left, top: at.top } : { left: 0, top: 0, visibility: 'hidden' }}
        >{text}</span>, document.body)}
    </span>
  )
}
