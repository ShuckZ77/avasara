import { useState, type ReactNode } from 'react'
import { ConfirmBox, type Question } from '@/components/ui/confirm'

/**
 * "Are you sure?" with buttons that say what they do. The browser's own box only offers OK and Cancel, which is
 * confusing when the question is about cancelling. Uses <dialog>: focus stays inside, Escape means no.
 * https://developer.mozilla.org/docs/Web/HTML/Reference/Elements/dialog
 */
export function useConfirm(): [(q: Question) => Promise<boolean>, ReactNode] {
  const [open, setOpen] = useState<{ q: Question; done: (yes: boolean) => void } | null>(null)
  const ask = (q: Question) => new Promise<boolean>((done) => setOpen({ q, done }))
  const answer = (yes: boolean) => { open?.done(yes); setOpen(null) }
  return [ask, open && <ConfirmBox q={open.q} onAnswer={answer} />]
}
