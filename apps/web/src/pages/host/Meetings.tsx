import { useState, useRef } from 'react'
import { ChevronDown, Pause, Pencil, Play, Plus, Trash2 } from 'lucide-react'
import { AvasaraError, hostCalls, MEETING_PLACES as MEETINGS, WHATSAPP_CALL, type EventType } from '@core/model.ts'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { SaveStatus, type SaveState } from '@/components/host/SaveStatus'
import { getStore, type EventTypeInput } from '@/data/store'
import { useHostArea } from '@/hooks/useHostArea'
import { cn } from '@/lib/utils'
import { PLACEHOLDER } from '@/lib/personas'
import { TemplateChips } from '@/components/host/TemplateChips'

const DURATIONS = [15, 30, 45, 60, 90]
const NOTICE = [[0, 'No notice'], [60, '1 hour'], [120, '2 hours'], [240, '4 hours'], [720, '12 hours'], [1440, '1 day'], [2880, '2 days']] as const
const WINDOW = [7, 14, 30, 60, 90]
const BUFFERS = [0, 5, 10, 15, 30]

const blank = (): EventTypeInput => ({ title: '', durationMin: 30, meeting: MEETINGS[0], active: true, minNoticeMin: 120, windowDays: 60, bufferBeforeMin: 0, bufferAfterMin: 0 })

/** Meeting types: list, add, edit, pause, delete. */
export function Meetings() {
  const { host, setHost } = useHostArea()
  const [editing, setEditing] = useState<EventTypeInput | null>(null)
  const [status, setStatus] = useState<SaveState>({ kind: 'idle' })

  // One change at a time: each check ("keep one active") runs against the result of the previous change.
  const busy = useRef(false)
  async function run(op: () => Promise<typeof host>) {
    if (busy.current) return false
    busy.current = true
    setStatus({ kind: 'saving' })
    try {
      setHost(await op())
      setStatus({ kind: 'saved' })
      return true
    } catch (e) {
      setStatus({ kind: 'error', message: e instanceof AvasaraError ? e.message : 'Something went wrong. Try again.' })
      return false
    } finally {
      busy.current = false
    }
  }

  async function remove(e: EventType) {
    if (!window.confirm(`Delete "${e.title}"? If people have booked it, it will be paused instead so their bookings stay.`)) return
    await run(() => getStore().deleteEventType(e.id))
  }

  return (
    <div className="enter">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-3xl">Meetings</h1>
        {!editing && <Button variant="action" onClick={() => { setEditing(blank()); setStatus({ kind: 'idle' }) }}><Plus className="size-4" aria-hidden="true" />New meeting type</Button>}
      </div>
      <p className="mt-1 text-[14.5px] text-muted-foreground">What people can book with you. Paused ones are hidden from your page.</p>

      {editing && (
        <Editor
          value={editing}
          onCancel={() => setEditing(null)}
          onSave={async (v) => { if (await run(() => getStore().saveEventType(v))) setEditing(null) }}
          saving={status.kind === 'saving'}
        />
      )}

      <SaveStatus state={status} />

      <ul className="mt-2 grid gap-3">
        {host.eventTypes.map((e) => (
          <li key={e.id} className={cn('flex flex-wrap items-center gap-3 rounded-2xl border bg-surface p-4', e.active ? 'border-line' : 'border-dashed border-line-strong opacity-75')}>
            <div className="min-w-0 flex-1">
              <p className="flex items-center gap-2 font-semibold">
                {e.title}
                {!e.active && <span className="rounded-full bg-warning-tint px-2 py-0.5 text-[12px] font-medium text-warning">Paused</span>}
              </p>
              <p className="text-[13.5px] text-muted-foreground">
                {e.durationMin} min · {e.meeting} · notice {NOTICE.find(([m]) => m === (e.minNoticeMin ?? 0))?.[1] ?? `${e.minNoticeMin} min`} · up to {e.windowDays ?? 60} days ahead
              </p>
            </div>
            <div className="flex gap-1">
              <Button variant="ghost" onClick={() => { setEditing({ ...e }); setStatus({ kind: 'idle' }) }} aria-label={`Edit ${e.title}`}><Pencil className="size-4" aria-hidden="true" /></Button>
              <Button variant="ghost" disabled={status.kind === 'saving'} onClick={() => run(() => getStore().saveEventType({ ...e, active: !e.active }))} aria-label={`${e.active ? 'Pause' : 'Resume'} ${e.title}`}>
                {e.active ? <Pause className="size-4" aria-hidden="true" /> : <Play className="size-4" aria-hidden="true" />}
              </Button>
              <Button variant="ghost" disabled={status.kind === 'saving'} onClick={() => remove(e)} aria-label={`Delete ${e.title}`}><Trash2 className="size-4 text-danger" aria-hidden="true" /></Button>
            </div>
          </li>
        ))}
      </ul>
    </div>
  )
}

function Editor({ value, onSave, onCancel, saving }: { value: EventTypeInput; onSave: (v: EventTypeInput) => void; onCancel: () => void; saving: boolean }) {
  const [v, setV] = useState(value)
  const [more, setMore] = useState(false)
  const set = (patch: Partial<EventTypeInput>) => setV((x) => ({ ...x, ...patch }))
  const chip = (on: boolean) => cn('rounded-full border px-3.5 py-1.5 text-[14px] transition-colors', on ? 'border-accent-ink bg-action-tint font-semibold' : 'border-line-strong hover:border-gold')
  const select = 'h-10 rounded-lg border border-input bg-surface px-2 text-[14px]'

  return (
    <form
      className="enter mt-5 grid gap-5 rounded-2xl border-2 border-gold bg-surface p-5"
      onSubmit={(e) => { e.preventDefault(); onSave({ ...v, title: v.title.trim() }) }}
      aria-label={v.id ? 'Edit meeting type' : 'New meeting type'}
    >
      <h2 className="text-xl">{v.id ? 'Edit meeting type' : 'New meeting type'}</h2>
      {!v.id && <TemplateChips onPick={(t) => setV({ ...blank(), ...t })} />}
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
      <fieldset>
        <legend className="mb-2 text-[14px] font-medium">Where</legend>
        <div className="flex flex-wrap gap-2">
          {MEETINGS.map((m) => <button key={m} type="button" aria-pressed={v.meeting === m} onClick={() => set({ meeting: m })} className={chip(v.meeting === m)}>{m}</button>)}
        </div>
        {hostCalls(v.meeting) && <p className="mt-2 text-[13.5px] text-muted-foreground">You call the guest{v.meeting === WHATSAPP_CALL ? ' on WhatsApp' : ''}. They must leave a phone number when they book.</p>}
      </fieldset>
      <div>
        <label htmlFor="m-desc" className="mb-1.5 block text-[14px] font-medium">Description <span className="font-normal text-muted-foreground">(optional, shown to guests)</span></label>
        <textarea id="m-desc" rows={2} maxLength={500} value={v.description ?? ''} onChange={(e) => set({ description: e.target.value || undefined })} className="w-full rounded-lg border border-input bg-surface px-3 py-2 text-base" />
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
          <label className="grid gap-1.5 text-[14px] font-medium">Most per day
            <input type="number" min={1} max={100} placeholder="No limit" value={v.dailyCap ?? ''} onChange={(e) => set({ dailyCap: e.target.value ? Number(e.target.value) : undefined })} className={select} />
          </label>
        </div>
      )}

      <div className="flex flex-wrap gap-2">
        <Button type="submit" variant="action" disabled={saving || !v.title.trim()}>{v.id ? 'Save changes' : 'Add meeting type'}</Button>
        <Button type="button" variant="ghost" onClick={onCancel}>Cancel</Button>
      </div>
    </form>
  )
}
