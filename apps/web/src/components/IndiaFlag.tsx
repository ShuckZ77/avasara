import { cn } from '@/lib/utils'

/**
 * Small waving Indian flag (3:2, saffron / white / green, navy Ashoka Chakra with 24 spokes).
 * Lightweight: CSS gradient + one inline SVG, sliced into strips that bob out of phase.
 * National colours are an allowed exception to the design tokens (docs/design.md).
 */
const SLICES = 8
const W = 24
const H = 16

const spokes = Array.from({ length: 24 }, (_, i) => {
  const a = (i * Math.PI) / 12
  return `M8 8L${(8 + 6.4 * Math.cos(a)).toFixed(2)} ${(8 + 6.4 * Math.sin(a)).toFixed(2)}`
}).join('')
const chakra = `url("data:image/svg+xml,${encodeURIComponent(
  `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 16 16'><circle cx='8' cy='8' r='7' fill='none' stroke='#000080' stroke-width='1.2'/><path d='${spokes}' stroke='#000080' stroke-width='0.5'/><circle cx='8' cy='8' r='1.2' fill='#000080'/></svg>`,
)}")`
const stripes = "linear-gradient(#FF9933 0 33.34%, #FFFFFF 33.34% 66.67%, #138808 66.67%)"
const C = H / 3 // chakra diameter = height of the white band

export function IndiaFlag({ className }: { className?: string }) {
  const sliceW = W / SLICES
  return (
    <span role="img" aria-label="Flag of India" className={cn('inline-flex align-middle', className)} style={{ width: W, height: H + 2 }}>
      {Array.from({ length: SLICES }, (_, i) => (
        <span
          key={i}
          className="flag-slice block"
          style={{
            width: sliceW,
            height: H,
            backgroundImage: `${chakra}, ${stripes}`,
            backgroundRepeat: 'no-repeat',
            backgroundSize: `${C}px ${C}px, ${W}px ${H}px`,
            backgroundPosition: `${W / 2 - C / 2 - i * sliceW}px ${H / 2 - C / 2}px, ${-i * sliceW}px 0`,
            animationDelay: `${i * -0.12}s`,
            borderRadius: i === 0 ? '1px 0 0 1px' : i === SLICES - 1 ? '0 1px 1px 0' : undefined,
          }}
        />
      ))}
    </span>
  )
}
