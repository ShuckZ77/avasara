import { useImperativeHandle, useState, type Ref } from 'react'
import { flushSync } from 'react-dom'
import { ChevronDown } from 'lucide-react'
import type { EventType } from '@core/model.ts'
import { questionProblem } from '@core/questions.ts'
import { GuestFields } from '@/components/booking/GuestFields'
import { QuestionBuilder } from '@/components/host/QuestionBuilder'
import { SummaryRow } from '@/components/host/SummaryRow'
import { Button } from '@/components/ui/button'
import type { EventTypeInput } from '@/data/store'
import type { RowProps } from '@/lib/meeting-form'
import { problemField } from '@/lib/question-sets'
import { cn } from '@/lib/utils'

export interface QuestionsHandle {
  /** Opens the first question that can't be saved yet, at its mistake. False: there is none. */
  fix(): boolean
}

/** The host's own questions to guests (core/questions.ts), next to the form as guests will see it. */
export function QuestionsRow({ v, set, open, onToggle, hostName, ref }: RowProps & { hostName: string; ref: Ref<QuestionsHandle> }) {
  const questions = v.questions ?? []
  const [at, setAt] = useState<string | null>(null) // the one question that is open
  const [tried, setTried] = useState<string | null>(null) // asked to be done or saved as it is: say what is wrong
  const [preview, setPreview] = useState(false)
  useImperativeHandle(ref, () => ({
    fix() {
      const q = questions.find(questionProblem)
      if (!q) return false
      flushSync(() => { if (!open) onToggle(); setAt(q.id); setTried(q.id) })
      document.getElementById(problemField(q))?.focus()
      return true
    },
  }))
  // Not while it is being written.
  const wrong = questions.filter((q) => questionProblem(q) && !(open && q.id === at && q.id !== tried)).length
  const summary = `${questions.length ? `${questions.length} question${questions.length > 1 ? 's' : ''}` : 'None yet'}${wrong ? `, ${wrong} need${wrong > 1 ? '' : 's'} fixing` : ''}`
  return (
    <SummaryRow id="questions" title="Questions for guests" summary={summary} open={open} onToggle={onToggle}>
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,20rem)] lg:gap-6">
        <QuestionBuilder questions={questions} onChange={(list) => set({ questions: list.length || v.id ? list : undefined })} at={at} setAt={setAt} tried={tried} setTried={setTried} />
        <div className="min-w-0">
          <button type="button" aria-expanded={preview} aria-controls="questions-preview" onClick={() => setPreview(!preview)} className="tap inline-flex items-center gap-1 text-[14px] font-medium text-accent-ink lg:hidden">
            See what guests see <ChevronDown className={cn('size-4 transition-transform', preview && 'rotate-180')} aria-hidden="true" />
          </button>
          <div id="questions-preview" className={cn('max-lg:mt-3 lg:sticky lg:top-24 lg:block', !preview && 'hidden')}>{open && <Preview v={v} hostName={hostName} />}</div>
        </div>
      </div>
    </SummaryRow>
  )
}

/** The real form, switched off, so it can never look different from what guests get. */
function Preview({ v, hostName }: { v: EventTypeInput; hostName: string }) {
  const questions = (v.questions ?? []).map((q) => ({ ...q, label: q.label.trim() || 'Your question', choices: [...new Set((q.choices ?? []).map((c) => c.trim()).filter(Boolean))] }))
  return (
    <fieldset disabled aria-label="Preview" className="rounded-xl border border-line bg-paper p-4 [&_:disabled]:opacity-100! [&_input]:bg-surface!">
      <p className="text-[13px] font-semibold text-muted-foreground">Preview</p>
      <GuestFields details={{ name: '', email: '', phone: '', notes: '', answers: {} }} onChange={() => {}} errors={{}} event={{ ...v, id: '', hostId: '', slug: '', questions } satisfies EventType} hostName={hostName.split(' ')[0]} demo={false} />
      <Button type="button" variant="action" className="mt-5 w-full">Confirm booking</Button>
    </fieldset>
  )
}
