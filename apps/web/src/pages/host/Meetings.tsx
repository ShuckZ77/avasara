import { useEffect, useRef, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { Check, ChevronDown, Copy, Pause, Pencil, Play, Plus, Trash2 } from 'lucide-react'
import { AvasaraError, GOOGLE_MEET, IN_PERSON, usesOwnLink, type EventType } from '@core/model.ts'
import { fillNote, goodJoinLink, INVITE_NOTE_MAX } from '@core/invite.ts'
import { linkPlace } from '@core/place.ts'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { MeetingPlace } from '@/components/host/MeetingPlace'
import { SaveStatus, type SaveState } from '@/components/host/SaveStatus'
import { getStore, type EventTypeInput } from '@/data/store'
import { useCopy } from '@/hooks/useCopy'
import { useConfirm } from '@/hooks/useConfirm'
import { Tip } from '@/components/ui/tip'
import { useHostArea } from '@/hooks/useHostArea'
import { useSchema } from '@/hooks/useSchema'
import { linkFor } from '@/lib/links'
import { cn } from '@/lib/utils'
import { PLACEHOLDER } from '@/lib/personas'
import { forgetLinkState } from '@/lib/routing'
import { TemplateChips } from '@/components/host/TemplateChips'

const DURATIONS = [15, 30, 45, 60, 90]
const NOTICE = [[0, 'No notice'], [60, '1 hour'], [120, '2 hours'], [240, '4 hours'], [720, '12 hours'], [1440, '1 day'], [2880, '2 days']] as const
const WINDOW = [7, 14, 30, 60, 90]
const BUFFERS = [0, 5, 10, 15, 30]

const blank = (): EventTypeInput => ({ title: '', durationMin: 30, meeting: GOOGLE_MEET, active: true, minNoticeMin: 120, windowDays: 60, bufferBeforeMin: 0, bufferAfterMin: 0 })

/** Meeting types: list, add, edit, pause, delete. */
export function Meetings() {
  const { host, setHost } = useHostArea()
  const { edit, field } = (useLocation().state ?? {}) as { edit?: string; field?: 'address' | 'link' } // My Home's next step opens one meeting to complete
  useEffect(() => { if (edit) forgetLinkState() }, [edit])
  const [editing, setEditing] = useState<EventTypeInput | null>(() => host.eventTypes.find((e) => e.id === edit) ?? null)
  const { copied, copy } = useCopy()
  const [status, setStatus] = useState<SaveState>({ kind: 'idle' })
  const [ask, question] = useConfirm()
  const addresses = (useSchema() ?? 0) >= 15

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
        {!editing && <Button variant="action" onClick={() => { setEditing(blank()); setStatus({ kind: 'idle' }) }}><Plus className="size-4" aria-hidden="true" />New meeting type</Button>}
      </div>

      {editing && (
        <Editor
          value={editing}
          hostName={host.profile.name}
          addresses={addresses}
          field={editing.id === edit ? field : undefined}
          onCancel={() => setEditing(null)}
          onSave={async (v) => { if (await run(() => getStore().saveEventType(v))) setEditing(null) }}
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
                {e.durationMin} min · {e.meeting}{addresses && e.meeting === IN_PERSON && !e.address && !e.detailsUnknown && <> · <span className="text-warning">No address yet</span></>}{usesOwnLink(e.meeting) && !e.joinLink && !e.detailsUnknown && <> · <span className="text-warning">No link yet</span></>} · notice {NOTICE.find(([m]) => m === (e.minNoticeMin ?? 0))?.[1] ?? `${e.minNoticeMin} min`} · up to {e.windowDays ?? 60} days ahead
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

/** What the guest gets: Google sends it, Avasara writes the words. */
function InvitePreview({ v, hostName }: { v: EventTypeInput; hostName: string }) {
  const meeting = v.title.trim() || 'Your meeting'
  const note = fillNote(v.inviteNote ?? '', { guest: 'Rahul Verma', host: hostName, meeting })
  return (
    <div className="mt-2 rounded-xl border border-line bg-paper p-3 text-[13.5px]">
      <p className="text-[12.5px] text-muted-foreground">Preview. Google emails this if your calendar is connected.</p>
      <p className="mt-1.5 font-semibold break-words">{meeting}: {hostName} and Rahul Verma</p>
      {note && <p className="mt-1.5 break-words whitespace-pre-line">{note}</p>}
      {usesOwnLink(v.meeting) && v.joinLink && <p className="mt-1.5 break-all">Join: {v.joinLink}</p>}
      {v.meeting === IN_PERSON && v.address?.trim() && <p className="mt-1.5 wrap-anywhere whitespace-pre-line">Where: {v.address.trim()}</p>}
      <p className="mt-1.5">Need to change it? <span className="text-accent-ink underline">Reschedule or cancel</span></p>
      <p className="mt-1.5">Rahul's notes and phone, if given.</p>
      <p className="mt-1.5 text-muted-foreground">Google adds the date, {v.meeting === GOOGLE_MEET ? 'the Meet link, ' : ''}and Yes, No and Maybe buttons.</p>
    </div>
  )
}

function Editor({ value, hostName, addresses, field, onSave, onCancel, saving }: { value: EventTypeInput; hostName: string; addresses: boolean; /** What the host came to fill in. */ field?: 'address' | 'link'; onSave: (v: EventTypeInput) => void; onCancel: () => void; saving: boolean }) {
  const [v, setV] = useState(value)
  const [more, setMore] = useState(false)
  const [missing, setMissing] = useState(false)
  const address = useRef<HTMLTextAreaElement>(null)
  useEffect(() => { if (field) document.getElementById(`m-${field}`)?.focus() }, [field, addresses]) // the address shows a moment later
  // In-person meetings from before addresses existed can still be saved without one.
  const needsAddress = addresses && v.meeting === IN_PERSON && !v.address?.trim() && !(value.id && value.meeting === IN_PERSON && !value.address)
  const link = v.joinLink?.trim() ?? ''
  const ownLink = usesOwnLink(v.meeting)
  const badLink = ownLink && !goodJoinLink(link)
  const set = (patch: Partial<EventTypeInput>) => setV((x) => ({ ...x, ...patch }))
  const chip = (on: boolean) => cn('rounded-full border px-3.5 py-1.5 text-[14px] transition-colors', on ? 'border-accent-ink bg-action-tint font-semibold' : 'border-line-strong hover:border-gold')
  const select = 'h-10 rounded-lg border border-input bg-surface px-2 text-[14px]'

  return (
    <form
      className="enter mt-5 grid gap-5 rounded-2xl border-2 border-gold bg-surface p-5"
      onSubmit={(e) => { e.preventDefault(); if (needsAddress) { setMissing(true); address.current?.focus(); return } onSave({ ...v, title: v.title.trim(), joinLink: link, meeting: ownLink ? linkPlace(link) : v.meeting }) }}
      aria-label={v.id ? 'Edit meeting type' : 'New meeting type'}
    >
      <h2 className="text-xl">{v.id ? 'Edit meeting type' : 'New meeting type'}</h2>
      {!v.id && <TemplateChips onPick={(t) => setV((x) => ({ ...blank(), inviteNote: x.inviteNote, ...t }))} />}
      <div>
        <label htmlFor="m-title" className="mb-1.5 block text-[14px] font-medium">Name</label>
        <Input id="m-title" required maxLength={80} value={v.title} onChange={(e) => set({ title: e.target.value })} placeholder={PLACEHOLDER.meetingTitle} />
      </div>
      <fieldset>
        <legend className="mb-2 text-[14px] font-medium">Length</legend>
        <div className="flex flex-wrap items-center gap-2">
          {DURATIONS.map((d) => <button key={d} type="button" aria-pressed={v.durationMin === d} onClick={() => set({ durationMin: d })} className={chip(v.durationMin === d)}>{d} min</button>)}
          <label className="flex items-center gap-1.5 text-[14px] text-muted-foreground">
            or
            <input type="number" min={5} max={480} step={5} aria-label="Custom length in minutes" value={v.durationMin} onChange={(e) => set({ durationMin: Number(e.target.value) })} className="h-9 w-20 rounded-lg border border-input bg-surface px-2 text-ink" />
            min
          </label>
        </div>
      </fieldset>
      <MeetingPlace meeting={v.meeting} onMeeting={(m) => set({ meeting: m })} link={v.joinLink ?? ''} onLink={(l) => set({ joinLink: l })}
        address={addresses ? { value: v.address ?? '', onChange: (a) => set({ address: a || undefined }), missing: missing && needsAddress, field: address } : undefined} />
      <div>
        <label htmlFor="m-desc" className="mb-1.5 block text-[14px] font-medium">Description <span className="font-normal text-muted-foreground">(optional, shown to guests)</span></label>
        <textarea id="m-desc" rows={2} maxLength={500} value={v.description ?? ''} onChange={(e) => set({ description: e.target.value || undefined })} className="w-full rounded-lg border border-input bg-surface px-3 py-2 text-base" />
      </div>

      <div>
        <label htmlFor="m-note" className="mb-1.5 block text-[14px] font-medium">Message in the invite <span className="font-normal text-muted-foreground">(optional)</span></label>
        <textarea id="m-note" rows={3} maxLength={INVITE_NOTE_MAX} placeholder="Hi {guest}, looking forward to our {meeting}. Please bring your questions." value={v.inviteNote ?? ''} onChange={(e) => set({ inviteNote: e.target.value || undefined })} aria-describedby="m-note-hint" className="w-full rounded-lg border border-input bg-surface px-3 py-2 text-base" />
        <p id="m-note-hint" className="mt-1 text-[13px] text-muted-foreground">{'{guest}, {host} and {meeting} are filled in for you.'}</p>
        <InvitePreview v={v} hostName={hostName} />
      </div>

      <button type="button" aria-expanded={more} onClick={() => setMore((m) => !m)} className="flex items-center gap-1 justify-self-start text-[14px] font-medium text-accent-ink">
        More options <ChevronDown className={cn('size-4 transition-transform', more && 'rotate-180')} aria-hidden="true" />
      </button>
      {more && (
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="grid gap-1.5 text-[14px] font-medium">Minimum notice
            <select className={select} value={v.minNoticeMin ?? 0} onChange={(e) => set({ minNoticeMin: Number(e.target.value) })}>
              {NOTICE.map(([m, l]) => <option key={m} value={m}>{l}</option>)}
            </select>
          </label>
          <label className="grid gap-1.5 text-[14px] font-medium">How far ahead
            <select className={select} value={v.windowDays ?? 60} onChange={(e) => set({ windowDays: Number(e.target.value) })}>
              {WINDOW.map((d) => <option key={d} value={d}>{d} days</option>)}
            </select>
          </label>
          <label className="grid gap-1.5 text-[14px] font-medium">Break before
            <select className={select} value={v.bufferBeforeMin ?? 0} onChange={(e) => set({ bufferBeforeMin: Number(e.target.value) })}>
              {BUFFERS.map((b) => <option key={b} value={b}>{b ? `${b} min` : 'None'}</option>)}
            </select>
          </label>
          <label className="grid gap-1.5 text-[14px] font-medium">Break after
            <select className={select} value={v.bufferAfterMin ?? 0} onChange={(e) => set({ bufferAfterMin: Number(e.target.value) })}>
              {BUFFERS.map((b) => <option key={b} value={b}>{b ? `${b} min` : 'None'}</option>)}
            </select>
          </label>
          <label className="grid gap-1.5 text-[14px] font-medium"><span>Most per day <span className="font-normal text-muted-foreground">(this meeting only)</span></span>
            <input type="number" min={1} max={100} placeholder="No limit" value={v.dailyCap ?? ''} onChange={(e) => set({ dailyCap: e.target.value ? Number(e.target.value) : undefined })} className={select} />
          </label>
        </div>
      )}

      <div className="flex flex-wrap gap-2">
        <Button type="submit" variant="action" disabled={saving || !v.title.trim() || badLink}>{v.id ? 'Save changes' : 'Add meeting type'}</Button>
        <Button type="button" variant="ghost" onClick={onCancel}>Don’t save</Button>
      </div>
    </form>
  )
}
