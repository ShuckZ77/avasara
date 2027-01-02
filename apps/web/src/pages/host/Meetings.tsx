import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { Check, Copy, Pause, Pencil, Play, Plus, Trash2 } from 'lucide-react'
import { AvasaraError, IN_PERSON, usesOwnLink, type EventType } from '@core/model.ts'
import { Button } from '@/components/ui/button'
import { MeetingEditor } from '@/components/host/MeetingEditor'
import { SaveStatus, type SaveState } from '@/components/host/SaveStatus'
import { getStore, type EventTypeInput } from '@/data/store'
import { useCopy } from '@/hooks/useCopy'
import { useConfirm } from '@/hooks/useConfirm'
import { Tip } from '@/components/ui/tip'
import { useHostArea } from '@/hooks/useHostArea'
import { useSchema } from '@/hooks/useSchema'
import { linkFor } from '@/lib/links'
import { blankMeeting, NOTICE } from '@/lib/meeting-form'
import { cn } from '@/lib/utils'
import { forgetLinkState } from '@/lib/routing'

/** Meeting types: list, add, edit, pause, delete. */
export function Meetings() {
  const { host, setHost } = useHostArea()
  const { edit, field } = (useLocation().state ?? {}) as { edit?: string; field?: 'address' | 'link' } // My Home's next step opens one meeting to complete
  useEffect(() => { if (edit) forgetLinkState() }, [edit])
  const [editing, setEditing] = useState<EventTypeInput | null>(() => host.eventTypes.find((e) => e.id === edit) ?? null)
  const { copied, copy } = useCopy()
  const [status, setStatus] = useState<SaveState>({ kind: 'idle' })
  const [ask, question] = useConfirm()
  const schema = useSchema() ?? 0
  const addresses = schema >= 15
  const unsaved = useRef(false)
  const setUnsaved = useCallback((dirty: boolean) => { unsaved.current = dirty }, [])
  const leave = () => ask({ title: 'Leave without saving?', body: 'Your changes to this meeting are not saved yet.', yes: 'Leave', no: 'Keep editing' })
  function close() {
    unsaved.current = false
    setEditing(null)
  }

  // One change at a time: each check ("keep one active") runs against the result of the previous change.
  const busy = useRef(false)
  async function run(op: () => Promise<typeof host>, done?: string, undo?: () => void) {
    if (busy.current) return false
    busy.current = true
    setStatus({ kind: 'saving' })
    try {
      setHost(await op())
      setStatus({ kind: 'saved', message: done, undo })
      return true
    } catch (e) {
      setStatus({ kind: 'error', message: e instanceof AvasaraError ? e.message : 'Something went wrong. Nothing was changed.', retry: () => void run(op, done, undo) })
      return false
    } finally {
      busy.current = false
    }
  }

  async function open(e: EventType) {
    if (editing?.id === e.id) return document.getElementById('m-heading')?.focus()
    if (unsaved.current && !await leave()) return
    setStatus({ kind: 'idle' })
    if (!e.detailsUnknown) return setEditing({ ...e })
    // Its link, address and message didn't load with the page. An empty field would look as if there were none.
    const fresh = await getStore().currentHost().catch(() => null)
    const again = fresh?.eventTypes.find((x) => x.id === e.id)
    if (!again || again.detailsUnknown) return setStatus({ kind: 'error', message: `${e.title} could not be opened. Check your connection and try again.`, retry: () => void open(e) })
    setHost(fresh!)
    setEditing(again)
  }

  async function remove(e: EventType) {
    if (!await ask({ title: `Delete ${e.title}?`, body: 'It disappears from your page. If people have already booked it, we pause it instead, so their bookings stay.', yes: 'Delete', no: 'Keep it', danger: true })) return
    await run(() => getStore().deleteEventType(e.id), `${e.title} is gone from your page.`)
  }

  /** Pausing hides a meeting; nothing is lost, so it offers Undo instead of asking first. */
  function setActive(e: EventType, active: boolean) {
    void run(() => getStore().saveEventType({ ...e, active }), active ? `${e.title} is back on your page.` : `${e.title} is paused. Guests can't see it; existing bookings stay.`, () => setActive(e, !active))
  }
  const activeCount = host.eventTypes.filter((e) => e.active).length

  return (
    <div className="enter">
      {/* Phones: title, what it is, then the button. Wider: the button sits beside the words. */}
      <div className="flex flex-col items-start gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-3xl">Meetings you offer</h1>
          <p className="mt-1 text-[14.5px] text-muted-foreground">The choices on your booking page. The people who booked are under <Link to="/app/bookings" className="underline underline-offset-2">Bookings</Link>.</p>
        </div>
        {!editing && <Button variant="action" onClick={() => { setEditing(blankMeeting()); setStatus({ kind: 'idle' }) }}><Plus className="size-4" aria-hidden="true" />New meeting type</Button>}
      </div>

      {editing && (
        <MeetingEditor
          key={editing.id ?? 'new'}
          value={editing}
          hostName={host.profile.name}
          schema={schema}
          field={editing.id === edit ? field : undefined}
          onDirty={setUnsaved}
          onCancel={async () => { if (!unsaved.current || await leave()) close() }}
          onSave={async (v) => { if (await run(() => getStore().saveEventType(v))) close() }}
          saving={status.kind === 'saving'}
        />
      )}

      <div className="my-3"><SaveStatus state={status} /></div>

      <ul className="grid gap-3">
        {host.eventTypes.map((e) => (
          <li key={e.id} className={cn('flex flex-wrap items-center gap-3 rounded-2xl border bg-surface p-4', e.active ? 'border-line' : 'border-dashed border-line-strong opacity-75')}>
            <div className="min-w-0 flex-1">
              <p className="flex items-center gap-2 font-semibold">
                {e.title}
                {!e.active && <span className="rounded-full bg-warning-tint px-2 py-0.5 text-[12px] font-medium text-warning">Paused</span>}
              </p>
              <p className="text-[13.5px] text-muted-foreground">
                {e.durationMin} min · {e.meeting}{addresses && e.meeting === IN_PERSON && !e.address && !e.detailsUnknown && <> · <span className="text-warning">No address yet</span></>}{usesOwnLink(e.meeting) && !e.joinLink && !e.detailsUnknown && <> · <span className="text-warning">No link yet</span></>} · notice {NOTICE.find(([m]) => m === (e.minNoticeMin ?? 0))?.[1] ?? `${e.minNoticeMin} min`} · up to {e.windowDays ?? 60} days ahead{e.guestGoogle && ' · Google sign-in'}
              </p>
            </div>
            <div className="-ml-2 flex flex-wrap gap-1 max-sm:w-full">
              <Tip text="Change the name, length, place or message"><Button variant="ghost" className="px-2.5" onClick={() => void open(e)} aria-label={`Edit ${e.title}`}><Pencil className="size-4" aria-hidden="true" />Edit</Button></Tip>
              {e.active && <Tip text="A link that opens your page at this meeting"><Button variant="ghost" className="px-2.5" onClick={() => copy(`${linkFor(host.profile.handle)}?meeting=${e.slug}`, e.id)} aria-label={`Copy link for ${e.title}`}>
                {copied === e.id ? <><Check className="size-4" aria-hidden="true" /><span role="status">Copied</span></> : <><Copy className="size-4" aria-hidden="true" />Copy link</>}
              </Button></Tip>}
              <Tip text={!e.active ? 'Show it on your page again' : activeCount === 1 ? 'Keep at least one meeting on your page' : 'Hide it from your page. Existing bookings stay.'}>
                <Button variant="ghost" className="px-2.5" disabled={status.kind === 'saving' || (e.active && activeCount === 1)} onClick={() => setActive(e, !e.active)} aria-label={`${e.active ? 'Pause' : 'Resume'} ${e.title}`}>
                  {e.active ? <><Pause className="size-4" aria-hidden="true" />Pause</> : <><Play className="size-4" aria-hidden="true" />Resume</>}
                </Button>
              </Tip>
              <Tip text={e.active && activeCount === 1 ? 'Keep at least one meeting on your page' : 'Remove it. We ask first.'}>
                <Button variant="ghost" className="px-2.5 text-danger" disabled={status.kind === 'saving' || (e.active && activeCount === 1)} onClick={() => remove(e)} aria-label={`Delete ${e.title}`}><Trash2 className="size-4" aria-hidden="true" />Delete</Button>
              </Tip>
            </div>
          </li>
        ))}
      </ul>
      {host.eventTypes.length > 0 && activeCount === 1 && <p className="mt-3 text-[13px] text-muted-foreground">Your page needs at least one meeting. Add another to pause or delete this one.</p>}
      {question}
    </div>
  )
}
