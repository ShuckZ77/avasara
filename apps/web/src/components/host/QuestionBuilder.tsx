import { useState } from 'react'
import { flushSync } from 'react-dom'
import { ArrowDown, ArrowUp, Plus, X } from 'lucide-react'
import { asksTooMuch, CHOICE_MAX, hasChoices, LABEL_MAX, questionProblem, QUESTIONS_MAX, type Question, type QuestionType } from '@core/questions.ts'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { selectStyle } from '@/lib/meeting-form'
import { labelProblem, newId, problemField, QUESTION_SETS } from '@/lib/question-sets'

const TYPES: [QuestionType, string][] = [['short', 'Short answer'], ['long', 'Long answer'], ['one', 'Choose one'], ['many', 'Choose several']]
const CHOICES_MAX = 8
const LINK = 'tap justify-self-start text-[14px] font-medium text-accent-ink'

const focus = (id: string) => document.getElementById(id)?.focus()

/** The list of questions; one at a time is open for changes. */
export function QuestionBuilder({ questions, onChange, at, setAt, tried, setTried }: {
  questions: Question[]
  onChange: (list: Question[]) => void
  at: string | null
  setAt: (id: string | null) => void
  tried: string | null
  setTried: (id: string | null) => void
}) {
  const [sets, setSets] = useState(false)
  const [clinic, setClinic] = useState(false)
  /** What was just removed or replaced, until the next change. `back`: where the focus goes after Undo. */
  const [undo, setUndo] = useState<{ text: string; list: Question[]; back: string } | null>(null)
  const change = (list: Question[], was: typeof undo = null) => { onChange(list); setUndo(was) }
  const patch = (id: string, p: Partial<Question>) => change(questions.map((q) => (q.id === id ? { ...q, ...p } : q)))
  const openAt = (id: string | null, then: string) => { flushSync(() => { setAt(id); setTried(null) }); focus(then) }

  function add() {
    const id = newId()
    flushSync(() => { change([...questions, { id, type: 'short', label: '', required: false }]); setAt(id); setTried(null) })
    focus('qb-label')
  }
  function done(q: Question) {
    if (!questionProblem(q)) return openAt(null, `qb-edit-${q.id}`)
    flushSync(() => setTried(q.id))
    focus(problemField(q))
  }
  function remove(i: number) {
    const list = questions.filter((_, n) => n !== i)
    flushSync(() => { change(list, { text: 'Question removed.', list: questions, back: `qb-edit-${questions[i].id}` }); setAt(null) })
    focus(list.length ? `qb-edit-${list[Math.min(i, list.length - 1)].id}` : 'qb-add')
  }
  function move(i: number, by: 1 | -1) {
    const list = [...questions];
    [list[i], list[i + by]] = [list[i + by], list[i]]
    flushSync(() => change(list))
    // The same button again, or the other one when it has nowhere left to go.
    const up = i + by === 0 ? false : i + by === list.length - 1 ? true : by < 0
    focus(`qb-${up ? 'up' : 'down'}-${questions[i].id}`)
  }
  function pick(name: string) {
    const list = QUESTION_SETS[name].map((q) => ({ ...q, id: newId() }))
    flushSync(() => { change(list, { text: `${name} questions added.`, list: questions, back: questions[0] ? `qb-edit-${questions[0].id}` : 'qb-add' }); setAt(null); setSets(false); setClinic(name === 'Clinic') })
    focus(`qb-edit-${list[0].id}`)
  }
  function takeBack({ list, back }: NonNullable<typeof undo>) {
    flushSync(() => { change(list); setAt(null); setClinic(false) })
    focus(back)
  }

  const n = questions.length
  return (
    <div className="grid min-w-0 content-start gap-3">
      <p className="flex justify-between gap-3 text-[13.5px] text-muted-foreground">Name and email are always asked.{n > 0 && <span className="tabular shrink-0">{n} of {QUESTIONS_MAX}</span>}</p>
      {!n || sets ? (
        <fieldset>
          <legend className="mb-2 text-[14px] font-medium">Start from{n > 0 && <span className="font-normal text-muted-foreground"> (replaces your questions)</span>}</legend>
          <div className="flex flex-wrap gap-2">
            {Object.keys(QUESTION_SETS).map((name) => <button key={name} type="button" onClick={() => pick(name)} className="rounded-full border border-dashed border-line-strong px-3.5 py-1.5 text-[14px] transition-colors hover:border-gold pointer-coarse:py-2.5">{name}</button>)}
          </div>
        </fieldset>
      ) : <button type="button" onClick={() => setSets(true)} className={LINK}>Use a ready-made set</button>}

      {n > 0 && (
        <ol className="grid gap-2">
          {questions.map((q, i) => (
            <li key={q.id} className={q.id === at ? 'grid gap-4 rounded-xl border-2 border-gold p-3 sm:p-4' : 'flex flex-wrap items-center gap-x-3 gap-y-1 rounded-xl border border-line px-3 py-2.5'}>
              {q.id === at
                ? <OpenQuestion q={q} tried={tried === q.id} set={(p) => patch(q.id, p)} onDone={() => done(q)} onRemove={() => remove(i)} />
                : (
                  <>
                    <div className="min-w-0 flex-1 basis-52">
                      <p className="text-[14.5px] font-medium wrap-anywhere"><span className="tabular mr-1.5 font-normal text-muted-foreground">{i + 1}</span>{q.label.trim() || 'New question'}</p>
                      <p className="text-[13px] text-muted-foreground">{TYPES.find(([t]) => t === q.type)![1]} · {q.required ? 'required' : 'optional'}</p>
                      {questionProblem(q) && <p className="text-[13px] text-danger">{questionProblem(q)}</p>}
                      {tooMuch(q) && <p className="mt-1 text-[13px] text-warning">{TOO_MUCH}</p>}
                    </div>
                    <div className="-ml-3 flex max-sm:w-full">
                      <Button id={`qb-edit-${q.id}`} variant="ghost" className="px-3" aria-label={`Edit question ${i + 1}`} onClick={() => openAt(q.id, 'qb-label')} type="button">Edit</Button>
                      {n > 1 && (
                        <>
                          <Button id={`qb-up-${q.id}`} type="button" variant="ghost" size="icon" className="size-10" aria-label={`Move question ${i + 1} up`} disabled={!i} onClick={() => move(i, -1)}><ArrowUp aria-hidden="true" /></Button>
                          <Button id={`qb-down-${q.id}`} type="button" variant="ghost" size="icon" className="size-10" aria-label={`Move question ${i + 1} down`} disabled={i === n - 1} onClick={() => move(i, 1)}><ArrowDown aria-hidden="true" /></Button>
                        </>
                      )}
                    </div>
                  </>
                )}
            </li>
          ))}
        </ol>
      )}

      <p role="status" className="text-[13.5px] text-success empty:-mt-3">
        {undo && <>{undo.text} <button type="button" onClick={() => takeBack(undo)} className="tap font-semibold text-accent-ink underline">Undo</button></>}
      </p>
      {clinic && n > 0 && <p className="text-[13.5px] text-muted-foreground">We left out symptoms on purpose. Ask about health in person.</p>}
      {n < QUESTIONS_MAX
        ? <Button id="qb-add" type="button" variant="outline" className="justify-self-start" onClick={add}><Plus aria-hidden="true" />Add a question</Button>
        : <p className="text-[13.5px]">Five is the most. Each question is one more reason to leave.</p>}
      {n === QUESTIONS_MAX - 1 && <p className="text-[13.5px] text-muted-foreground">Keep only what you need before the meeting.</p>}
      <p className="text-[13px] text-muted-foreground">Don’t ask for health details, ID numbers or passwords.</p>
    </div>
  )
}

const TOO_MUCH = 'Please don’t ask this here. Keep health details, ID numbers and passwords out of a booking form.'
const tooMuch = (q: Question) => asksTooMuch([q.label, ...(hasChoices(q.type) ? q.choices ?? [] : [])].join('\n'))

function OpenQuestion({ q, tried, set, onDone, onRemove }: { q: Question; tried: boolean; set: (p: Partial<Question>) => void; onDone: () => void; onRemove: () => void }) {
  const problem = tried ? questionProblem(q) : null
  const inLabel = problem && labelProblem(q)
  const choices = q.choices ?? []
  const setChoice = (i: number, text: string) => set({ choices: choices.map((c, n) => (n === i ? text : c)) })
  function addChoice() {
    flushSync(() => set({ choices: [...choices, ''] }))
    focus(`qb-choice-${choices.length}`)
  }
  function removeChoice(i: number) {
    flushSync(() => set({ choices: choices.filter((_, n) => n !== i) }))
    focus(choices.length > 1 ? `qb-choice-${Math.min(i, choices.length - 2)}` : 'qb-add-choice')
  }
  /** Enter goes on to the next field. It would save the whole meeting. */
  const onEnter = (next: () => void) => (e: React.KeyboardEvent) => { if (e.key === 'Enter' && !e.nativeEvent.isComposing) { e.preventDefault(); next() } }
  const error = problem && <p id="qb-err" className="mt-1.5 text-[13px] text-danger">{problem}</p>
  return (
    <>
      <div>
        <label htmlFor="qb-label" className="mb-1.5 block text-[14px] font-medium">Question</label>
        <Input id="qb-label" maxLength={LABEL_MAX} value={q.label} onChange={(e) => set({ label: e.target.value })} onKeyDown={onEnter(() => focus('qb-type'))} aria-invalid={!!inLabel} aria-describedby={inLabel ? 'qb-err' : undefined} />
        {inLabel && error}
        <p role="status" className="mt-1.5 text-[13px] text-warning empty:mt-0">{tooMuch(q) && TOO_MUCH}</p>
      </div>
      <label className="grid gap-1.5 text-[14px] font-medium">Answer type
        {/* Choices stay in the draft while the type is text, so changing back loses nothing. */}
        <select id="qb-type" className={`${selectStyle} w-full text-base font-normal sm:w-56`} value={q.type} onChange={(e) => { const type = e.target.value as QuestionType; set({ type, ...(hasChoices(type) && !choices.length ? { choices: ['', ''] } : {}) }) }}>
          {TYPES.map(([t, name]) => <option key={t} value={t}>{name}</option>)}
        </select>
      </label>
      {hasChoices(q.type) && (
        <fieldset aria-describedby={problem && !inLabel ? 'qb-err' : undefined}>
          <legend className="mb-1.5 text-[14px] font-medium">Choices</legend>
          <ul className="grid gap-2">
            {choices.map((c, i) => (
              <li key={i} className="flex items-center gap-1">
                <Input id={`qb-choice-${i}`} aria-label={`Choice ${i + 1}`} maxLength={CHOICE_MAX} value={c} onChange={(e) => setChoice(i, e.target.value)} onKeyDown={onEnter(() => (i < choices.length - 1 ? focus(`qb-choice-${i + 1}`) : choices.length < CHOICES_MAX && addChoice()))} />
                <Button type="button" variant="ghost" size="icon" className="size-10" aria-label={`Remove choice ${i + 1}`} onClick={() => removeChoice(i)}><X aria-hidden="true" /></Button>
              </li>
            ))}
          </ul>
          {!inLabel && error}
          {choices.length < CHOICES_MAX && <button id="qb-add-choice" type="button" onClick={addChoice} className={`${LINK} mt-3 inline-flex items-center gap-1`}><Plus className="size-4" aria-hidden="true" />Add a choice</button>}
        </fieldset>
      )}
      <label className="tap flex cursor-pointer items-center gap-2 justify-self-start text-[14px] font-medium">
        <input type="checkbox" className="size-4 accent-accent-ink" checked={q.required} onChange={(e) => set({ required: e.target.checked })} />
        Guests must answer
      </label>
      <div className="flex flex-wrap gap-2">
        <Button type="button" variant="outline" onClick={onDone}>Done</Button>
        <Button type="button" variant="ghost" className="text-danger" onClick={onRemove}>Remove</Button>
      </div>
    </>
  )
}
