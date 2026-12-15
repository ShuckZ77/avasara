// Small four-point stars around the label: position, size and start time of each twinkle.
const STARS = [
  { className: '-top-2 left-3 size-3', delay: '0s' },
  { className: '-right-1.5 -top-1.5 size-3.5', delay: '0.7s' },
  { className: '-bottom-1.5 right-6 size-2.5', delay: '1.4s' },
]

/** Honest label for a feature that isn't built yet, with a soft gold twinkle (still when motion is reduced). */
export function ComingSoon() {
  return (
    <span className="relative inline-flex shrink-0 rounded-full border border-gold bg-action-tint px-3 py-1 text-[12.5px] font-semibold text-accent-ink">
      Coming soon
      {STARS.map(({ className, delay }) => (
        <svg key={className} viewBox="0 0 24 24" aria-hidden="true" className={`twinkle pointer-events-none absolute fill-gold ${className}`} style={{ animationDelay: delay }}>
          <path d="M12 0c1.2 7.2 4.8 10.8 12 12-7.2 1.2-10.8 4.8-12 12-1.2-7.2-4.8-10.8-12-12C7.2 10.8 10.8 7.2 12 0Z" />
        </svg>
      ))}
    </span>
  )
}
