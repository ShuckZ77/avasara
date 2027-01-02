import { useEffect, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import { IN_PERSON, usesOwnLink } from '@core/model.ts'
import { goodJoinLink } from '@core/invite.ts'
import { linkPlace } from '@core/place.ts'
import { questionsToSave } from '@core/questions.ts'
import { InviteRow } from '@/components/host/InviteRow'
import { MeetingPlace } from '@/components/host/MeetingPlace'
import { QuestionsRow, type QuestionsHandle } from '@/components/host/QuestionsRow'
import { RulesRow } from '@/components/host/RulesRow'
import { TemplateChips } from '@/components/host/TemplateChips'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import type { EventTypeInput } from '@/data/store'
import { blankMeeting } from '@/lib/meeting-form'
import { PLACEHOLDER } from '@/lib/personas'
import { newId } from '@/lib/question-sets'
import { cn } from '@/lib/utils'

const DURATIONS = [15, 30, 45, 60, 90]
type Row = 'questions' | 'invite' | 'rules'
/** To compare drafts: a field left empty again is not a change. */
const written = (v: EventTypeInput) => JSON.stringify(v, (_key, x) => (x === '' ? undefined : x))

interface EditorProps {
  value: EventTypeInput
  hostName: string
  /** Which database file was run (hooks/useSchema.ts): 15 keeps an address, 16 questions and a time limit. */
  schema: number
  /** What the host came to fill in. */
  field?: 'address' | 'link'
  onSave: (v: EventTypeInput) => void
  onCancel: () => void
  /** Told whether leaving now would lose something. */
  onDirty: (dirty: boolean) => void
  saving: boolean
}

/** Add or edit one meeting type: what every meeting needs is open, the rest is in closed rows that say what they are set to. */
export function MeetingEditor({ value, hostName, schema, field, onSave, onCancel, onDirty, saving }: EditorProps) {
  const [v, setV] = useState(value)
  const [open, setOpen] = useState<Partial<Record<Row, boolean>>>({})
  const [missing, setMissing] = useState(false)
  const [unnamed, setUnnamed] = useState(false)
  const address = useRef<HTMLTextAreaElement>(null)
  const questions = useRef<QuestionsHandle>(null)
  const heading = useRef<HTMLHeadingElement>(null)
  const addresses = schema >= 15
  useEffect(() => { if (!field) heading.current?.focus() }, [field])
  const dirty = written(v) !== written(value)
  useEffect(() => onDirty(dirty), [dirty, onDirty])
  useEffect(() => { if (field) document.getElementById(`m-${field}`)?.focus() }, [field, addresses]) // the address shows a moment later
  // In-person meetings from before addresses existed can still be saved without one.
  const needsAddress = addresses && v.meeting === IN_PERSON && !v.address?.trim() && !(value.id && value.meeting === IN_PERSON && !value.address)
  const link = v.joinLink?.trim() ?? ''
  const ownLink = usesOwnLink(v.meeting)
  const badLink = ownLink && !goodJoinLink(link)
  const set = (patch: Partial<EventTypeInput>) => setV((x) => ({ ...x, ...patch }))
  const chip = (on: boolean) => cn('rounded-full border px-3.5 py-1.5 pointer-coarse:py-2.5 text-[14px] transition-colors', on ? 'border-accent-ink bg-action-tint font-semibold' : 'border-line-strong hover:border-gold')
  const row = (id: Row) => ({ v, set, open: !!open[id], onToggle: () => setOpen((o) => ({ ...o, [id]: !o[id] })) })
  /** Opens a row at once, so a field inside it can take the focus. */
  const reveal = (id: Row) => flushSync(() => setOpen((o) => ({ ...o, [id]: true })))

  return (
    <form
      className="enter mt-5 grid gap-5 rounded-2xl border-2 border-gold bg-surface p-5"
      onSubmit={(e) => { e.preventDefault(); if (!v.title.trim()) { setUnnamed(true); document.getElementById('m-title')?.focus(); return } if (needsAddress) { setMissing(true); address.current?.focus(); return } if (questions.current?.fix()) return; onSave({ ...v, ...(v.questions ? { questions: questionsToSave(v.questions, value.questions ?? [], newId) } : {}), title: v.title.trim(), joinLink: link, meeting: ownLink ? linkPlace(link) : v.meeting }) }}
      // The browser checks closed rows too, and can only point at a field it can show. This runs before it does.
      // https://html.spec.whatwg.org/multipage/form-control-infrastructure.html#interactively-validate-the-constraints
      onInvalidCapture={(e) => { const id = (e.target as Element).closest<HTMLElement>('[data-row]')?.dataset.row; if (id) reveal(id as Row) }}
      aria-label={v.id ? 'Edit meeting type' : 'New meeting type'}
    >
      <h2 id="m-heading" ref={heading} tabIndex={-1} className="scroll-mt-24 text-xl outline-none">{v.id ? 'Edit meeting type' : 'New meeting type'}</h2>
      {!v.id && <TemplateChips onPick={(t) => setV((x) => ({ ...blankMeeting(), inviteNote: x.inviteNote, questions: x.questions, changeNoticeMin: x.changeNoticeMin, guestGoogle: x.guestGoogle, ...t }))} />}
      <div>
        <label htmlFor="m-title" className="mb-1.5 block text-[14px] font-medium">Name</label>
        <Input id="m-title" aria-required maxLength={80} aria-invalid={unnamed && !v.title.trim()} aria-describedby={unnamed && !v.title.trim() ? 'm-title-err' : undefined} value={v.title} onChange={(e) => set({ title: e.target.value })} placeholder={PLACEHOLDER.meetingTitle} />
        {unnamed && !v.title.trim() && <p id="m-title-err" role="alert" className="mt-1 text-[13px] text-danger">Give the meeting a name.</p>}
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

      <div className="divide-y divide-line rounded-xl border border-line">
        {schema >= 16 && <QuestionsRow {...row('questions')} ref={questions} hostName={hostName} />}
        <InviteRow {...row('invite')} hostName={hostName} limit={schema >= 16} />
        <RulesRow {...row('rules')} limit={schema >= 16} />
      </div>

      <div className="flex flex-wrap gap-2">
        <Button type="submit" variant="action" disabled={saving || badLink}>{v.id ? 'Save changes' : 'Add meeting type'}</Button>
        <Button type="button" variant="ghost" onClick={onCancel}>Don’t save</Button>
      </div>
    </form>
  )
}
