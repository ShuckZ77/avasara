import { useRef, useState } from 'react'
import { NotebookPen } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Tip } from '@/components/ui/tip'
import { messageOf } from '@/data/errors'
import { NOTE_MAX } from '@core/limits.ts'
import { getStore, type HostBooking } from '@/data/store'
import { cn } from '@/lib/utils'

/** Text with its https links clickable. Nothing else is interpreted. */
export function WithLinks({ text }: { text: string }) {
  return text.split(/(https:\/\/[^\s<>"]+)/).map((part, i) => (i % 2 ? <a key={i} href={part} target="_blank" rel="noopener noreferrer" className="break-all underline underline-offset-2">{part}</a> : part))
}

/** The host's private note on a booking: references, links, what to remember. Guests never see it. */
export function HostNote({ b, lastTime }: { b: HostBooking; lastTime?: { day: string; text: string } }) {
  const [note, setNote] = useState(b.hostNote ?? '')
  const [draft, setDraft] = useState<string | null>(null) // null: not editing
  const [state, setState] = useState<'' | 'saving' | 'saved'>('')
  const [error, setError] = useState('')
  const box = useRef<HTMLDivElement>(null)

  async function save() {
    if (draft === null) return
    setState('saving')
    setError('')
    try {
      await getStore().saveBookingNote(b.id, draft.trim())
      setNote(draft.trim())
      setDraft(null)
      setState('saved')
      window.setTimeout(() => setState(''), 2500)
    } catch (e) {
      setState('')
      setError(`${messageOf(e)} Your text is still here.`)
    }
  }
  const left = NOTE_MAX - (draft?.length ?? 0)
  const edit = () => { setDraft(note); setError(''); requestAnimationFrame(() => box.current?.querySelector('textarea')?.focus()) }

  return (
    <div ref={box} className="mt-3 text-[13.5px]">
      {lastTime && !note && draft === null && (
        <p className="mb-1.5 border-l-2 border-gold pl-2.5 break-words whitespace-pre-line text-muted-foreground"><span className="font-medium text-ink">Last time, {lastTime.day}:</span> <WithLinks text={lastTime.text} /></p>
      )}
      {draft !== null ? (
        <form className="grid gap-2" onSubmit={(e) => { e.preventDefault(); void save() }}>
          <label className="grid gap-1.5 font-medium">Private note
            <textarea rows={3} maxLength={NOTE_MAX} value={draft} onChange={(e) => setDraft(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); void save() } }}
              placeholder="What to prepare, what you agreed, a link to a file…" className="w-full rounded-lg border border-input bg-surface px-3 py-2 text-base font-normal" />
          </label>
          <p className="text-[13px] text-muted-foreground">Only you see this. Paste links to files too. Please don’t keep medical records here.</p>
          <div className="flex flex-wrap items-center gap-2">
            <Button type="submit" variant="action" disabled={state === 'saving' || draft.trim() === note}>{state === 'saving' ? 'Saving…' : 'Save note'}</Button>
            <Button type="button" variant="ghost" onClick={() => { setDraft(null); setError('') }}>Don’t save</Button>
            <span className={cn('tabular ml-auto text-[13px]', left <= 50 ? 'font-medium text-danger' : 'text-muted-foreground')}>{left} left</span>
          </div>
        </form>
      ) : note ? (
        <div className="rounded-lg bg-action-tint/60 px-3 py-2">
          <p className="break-words whitespace-pre-line"><span className="text-muted-foreground">Your private note: </span><WithLinks text={note} /></p>
          <button type="button" onClick={edit} aria-label={`Edit note for ${b.guestName}`} className="tap mt-1 text-[13px] font-medium text-accent-ink">Edit note</button>
        </div>
      ) : (
        <Tip text="References, links, reminders. Only you see it."><button type="button" onClick={edit} aria-label={`Add a note for ${b.guestName}`} className="tap inline-flex items-center gap-1 font-medium text-accent-ink"><NotebookPen className="size-3.5" aria-hidden="true" />Add note</button></Tip>
      )}
      <span role="status" className="ml-2 text-[13px] text-success">{state === 'saved' ? 'Saved' : ''}</span>
      {error && <p role="alert" className="mt-1 text-danger">{error}</p>}
    </div>
  )
}
