import { useEffect, useRef } from 'react'
import { Button } from '@/components/ui/button'

export interface Question {
  title: string
  body: string
  /** What happens, in words: "Cancel booking", never "OK". */
  yes: string
  /** What stays: "Keep booking". */
  no: string
  danger?: boolean
}

/** The box behind useConfirm (hooks/useConfirm.tsx). */
export function ConfirmBox({ q, onAnswer }: { q: Question; onAnswer: (yes: boolean) => void }) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const d = ref.current
    if (d && !d.open) d.showModal()
    return () => d?.close()
  }, [])
  return (
    <dialog
      ref={ref}
      aria-labelledby="confirm-title" aria-describedby="confirm-body"
      onCancel={(e) => { e.preventDefault(); onAnswer(false) }}
      onClick={(e) => { if (e.target === ref.current) onAnswer(false) }} // outside the box
      className="pop-in m-auto w-[min(400px,calc(100vw-32px))] rounded-2xl border border-line bg-surface p-0 text-ink shadow-lg backdrop:bg-black/50"
    >
      <div className="p-5">
        <h2 id="confirm-title" className="text-xl">{q.title}</h2>
        <p id="confirm-body" className="mt-2 text-[14.5px] text-muted-foreground">{q.body}</p>
        <div className="mt-5 flex flex-wrap justify-end gap-2">
          <Button type="button" variant="outline" autoFocus onClick={() => onAnswer(false)}>{q.no}</Button>
          <Button type="button" variant={q.danger ? 'destructive' : 'action'} onClick={() => onAnswer(true)}>{q.yes}</Button>
        </div>
      </div>
    </dialog>
  )
}
