import { cn } from '@/lib/utils'

export type SaveState =
  | { kind: 'idle' | 'saving' }
  /** `message`: what changed, in words (default "Saved"). `undo`: offer to put it back. */
  | { kind: 'saved'; message?: string; undo?: () => void }
  | { kind: 'error'; message: string; retry?: () => void }

/** What just happened on an editing page, with Undo or Try again where it helps (announced to screen readers). */
export function SaveStatus({ state }: { state: SaveState }) {
  const action = state.kind === 'saved' && state.undo ? { label: 'Undo', run: state.undo } : state.kind === 'error' && state.retry ? { label: 'Try again', run: state.retry } : null
  return (
    <p aria-live="polite" className={cn('min-h-5 text-[13.5px]', state.kind === 'error' ? 'text-danger' : 'text-success')}>
      {state.kind === 'saving' ? <span className="text-muted-foreground">Saving…</span> : state.kind === 'saved' ? state.message ?? 'Saved' : state.kind === 'error' ? state.message : ''}
      {action && <> <button type="button" onClick={action.run} className="tap font-semibold text-accent-ink underline">{action.label}</button></>}
    </p>
  )
}
