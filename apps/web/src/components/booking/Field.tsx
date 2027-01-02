import type { ReactNode } from 'react'

/** A label, its field, and below it the mistake or else the hint. `live`: the hint can change while the guest types. */
export function Field({ id, label, hint, live, error, children }: { id: string; label: string; hint?: ReactNode; live?: boolean; error?: string; children: ReactNode }) {
  return (
    <div>
      <label htmlFor={id} className="mb-1.5 block text-[14px] font-medium wrap-anywhere">{label}</label>
      {children}
      {error
        ? <p id={`${id}-err`} className="mt-1.5 text-[13px] text-danger">{error}</p>
        : hint && <p id={`${id}-hint`} role={live ? 'status' : undefined} className="mt-1.5 text-[13px] wrap-anywhere text-muted-foreground">{hint}</p>}
    </div>
  )
}
