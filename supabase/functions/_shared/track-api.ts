// "track": saves anonymous product events (docs/modules/analytics.md). Public, so everything is checked again here:
// known names and properties only, short simple values, limits per visitor address. The server sets the time and host.
import { ALLOWED_EVENTS, SOURCE_PATTERN } from './core/events.ts'
import { AvasaraError, HANDLE_PATTERN } from './core/model.ts'
import type { Guard } from './guard.ts'

export interface CleanEvent { name: string; props: Record<string, unknown>; handle: string | null }
export interface TrackDeps { guard: Guard; save(session: string, width: string, events: CleanEvent[]): Promise<void> }

const bad = () => new AvasaraError('AVA-2005', 'Check the details and try again.')
const simple = (v: unknown): boolean => typeof v === 'boolean' || (typeof v === 'number' && Number.isFinite(v) && Math.abs(v) < 1e6) || (typeof v === 'string' && /^[A-Za-z0-9_:/*-]{0,40}$/.test(v))

export async function track(input: unknown, deps: TrackDeps): Promise<{ saved: number }> {
  const b = input as { session?: unknown; width?: unknown; events?: unknown } | null
  if (!b || typeof b.session !== 'string' || !/^[0-9a-z]{4,16}$/.test(b.session) || !['phone', 'tablet', 'desktop'].includes(b.width as string)
    || !Array.isArray(b.events) || !b.events.length || b.events.length > 30) throw bad()
  await deps.guard.visitor('track')
  const events = b.events.flatMap((e: { name?: unknown; props?: Record<string, unknown>; handle?: unknown } | null): CleanEvent[] => {
    const name = String(e?.name)
    if (!Object.hasOwn(ALLOWED_EVENTS, name)) return []
    const props: Record<string, unknown> = {}
    for (const k of ALLOWED_EVENTS[name as keyof typeof ALLOWED_EVENTS] as readonly string[]) {
      const v = e?.props?.[k]
      if (k === 'src' ? typeof v === 'string' && SOURCE_PATTERN.test(v) : simple(v) || (k === 'fields' && Array.isArray(v) && v.length <= 6 && v.every(simple))) props[k] = v
    }
    return [{ name, props, handle: typeof e?.handle === 'string' && HANDLE_PATTERN.test(e.handle) ? e.handle : null }]
  })
  if (events.length) await deps.save(b.session, b.width as string, events)
  return { saved: events.length }
}
