import { cn } from '@/lib/utils'

export type SaveState = { kind: 'idle' | 'saving' | 'saved' } | { kind: 'error'; message: string }

/** "Saved" / error line used by the editing pages (announced to screen readers). */
export function SaveStatus({ state }: { state: SaveState }) {
  return (
    <p aria-live="polite" className={cn('min-h-5 text-[13.5px]', state.kind === 'error' ? 'text-danger' : 'text-success')}>
      {state.kind === 'saving' ? <span className="text-muted-foreground">Saving…</span> : state.kind === 'saved' ? 'Saved' : state.kind === 'error' ? state.message : ''}
    </p>
  )
}
