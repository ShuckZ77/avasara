import { ANSWER_MAX, type GivenAnswers, type Question } from '@core/questions.ts'
import { Field } from '@/components/booking/Field'
import { Input } from '@/components/ui/input'
import { answerProblem } from '@/lib/guest-details'

const AREA = 'block w-full rounded-lg border border-input bg-surface px-3 py-2 text-base focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-ink aria-invalid:border-danger'
const CHOICE = 'flex min-h-11 cursor-pointer items-center gap-2.5 border border-line-strong text-[15px] transition-colors hover:border-gold has-checked:border-accent-ink has-checked:bg-action-tint has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-accent-ink'
const MARK = 'size-4 shrink-0 accent-accent-ink outline-none'
/** More than this many choices become a list to open. */
const PILLS = 5

/** The host's own questions, looking like the rest of the form. Each one's first field has the id "q-" and the question's
 *  id, so a mistake can be focused. `errors`: what was wrong at the last try. */
export function QuestionFields({ questions, answers, errors = {}, onChange }: { questions: Question[]; answers: GivenAnswers; errors?: Record<string, string>; onChange: (a: GivenAnswers) => void }) {
  return questions.map((q) => {
    const id = `q-${q.id}`, given = answers[q.id]
    const error = errors[q.id] ? answerProblem(q, answers) ?? undefined : undefined // gone once it is put right
    const label = q.required ? q.label : `${q.label} (optional)`
    const set = (v: string | string[]) => onChange({ ...answers, [q.id]: v })
    const marks = { 'aria-invalid': !!error, 'aria-describedby': error ? `${id}-err` : undefined }

    if (q.type === 'many' || (q.type === 'one' && q.choices!.length <= PILLS)) {
      const many = q.type === 'many'
      const picked = many ? (Array.isArray(given) ? given : []) : [given]
      return (
        <fieldset key={q.id} role={many ? undefined : 'radiogroup'} aria-invalid={many ? undefined : !!error} aria-describedby={marks['aria-describedby']}>
          <legend className="mb-1.5 text-[14px] font-medium wrap-anywhere">{label}</legend>
          <div className={many ? 'grid gap-2' : 'flex flex-wrap gap-2'}>
            {q.choices!.map((c, i) => (
              <label key={c} className={`${CHOICE} ${many ? 'rounded-lg px-3 py-2' : 'rounded-[22px] px-4 py-2'}`}>
                <input
                  type={many ? 'checkbox' : 'radio'} name={id} id={i ? undefined : id} className={MARK} checked={picked.includes(c)}
                  onChange={() => set(!many ? c : picked.includes(c) ? picked.filter((x) => x !== c) as string[] : [...picked as string[], c])}
                  // An optional answer can be taken back: a second tap on it. (A first tap comes here with the old answer.)
                  onClick={many || q.required || given !== c ? undefined : () => set('')}
                />
                <span className="min-w-0 wrap-anywhere">{c}</span>
              </label>
            ))}
          </div>
          {error && <p id={`${id}-err`} className="mt-1.5 text-[13px] text-danger">{error}</p>}
        </fieldset>
      )
    }

    const text = typeof given === 'string' ? given : ''
    if (q.type === 'one') {
      return (
        <Field key={q.id} id={id} label={label} error={error}>
          <select id={id} value={text} onChange={(e) => set(e.target.value)} {...marks} className={`${AREA} h-11`}>
            <option value="">Choose…</option>
            {q.choices!.map((c) => <option key={c}>{c}</option>)}
          </select>
        </Field>
      )
    }
    const max = ANSWER_MAX[q.type], left = max - text.length
    const hint = left <= 100 ? `${left} left` : undefined
    const field = { id, maxLength: max, value: text, onChange: (e: { target: { value: string } }) => set(e.target.value), ...marks, ...(hint && !error ? { 'aria-describedby': `${id}-hint` } : {}) }
    return (
      <Field key={q.id} id={id} label={label} error={error} hint={hint}>
        {q.type === 'short' ? <Input {...field} /> : <textarea rows={3} {...field} className={AREA} />}
      </Field>
    )
  })
}
