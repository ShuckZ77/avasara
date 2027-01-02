import { useState, type ReactNode } from 'react'
import { hostCalls, WHATSAPP_CALL, type EventType } from '@core/model.ts'
import { hasChoices } from '@core/questions.ts'
import { Field } from '@/components/booking/Field'
import { QuestionFields } from '@/components/booking/QuestionFields'
import { Input } from '@/components/ui/input'
import { emailFix, type DetailErrors, type Details } from '@/lib/guest-details'
import { PLACEHOLDER } from '@/lib/personas'

/** What a guest fills in. Each field's id is "f-" and its name in Details, so a mistake can be focused.
 *  `hostName`: the first name. */
export function GuestFields({ details, onChange, errors, event, hostName, demo, forGuest, who, askedEmail }: {
  details: Details
  onChange: (d: Details) => void
  errors: DetailErrors
  event: EventType
  hostName: string
  demo: boolean
  /** The host fills this in for someone: their first name. */
  forGuest?: string
  /** In place of Name and Email: who signed in with Google. */
  who?: ReactNode
  /** Confirm was pressed with this address, which looks like a slip: ask now, even if they never left the field. */
  askedEmail?: string
}) {
  const byPhone = hostCalls(event.meeting)
  const onWhatsApp = event.meeting === WHATSAPP_CALL
  const questions = event.questions ?? []
  const [noting, setNoting] = useState(false)
  // Only once the guest has left the field: half an address often looks like a slip.
  const [left, setLeft] = useState(details.email)
  const asked = askedEmail === details.email
  const fix = asked || left === details.email ? emailFix(details.email) : null
  return (
    <div className="mt-5 grid gap-4">
      {who ?? <><Field id="f-name" label="Name" error={errors.name}>
        <Input id="f-name" maxLength={80} autoComplete="name" value={details.name} aria-invalid={!!errors.name} aria-describedby={errors.name ? 'f-name-err' : undefined} onChange={(e) => onChange({ ...details, name: e.target.value })} placeholder={PLACEHOLDER.guestName} />
      </Field>
      <Field id="f-email" label="Email" live error={errors.email} hint={fix
        ? <>Did you mean {fix}? <button type="button" onClick={() => { onChange({ ...details, email: fix }); document.getElementById('f-email')?.focus() }} className="tap font-medium text-accent-ink underline">Use this</button>{asked && ' or confirm again if yours is right.'}</>
        : 'For details about this meeting.'}>
        <Input id="f-email" maxLength={254} type="email" inputMode="email" autoComplete="email" value={details.email} aria-invalid={!!errors.email} aria-describedby={errors.email ? 'f-email-err' : 'f-email-hint'} onChange={(e) => onChange({ ...details, email: e.target.value })} onBlur={() => setLeft(details.email)} placeholder={PLACEHOLDER.guestEmail} />
      </Field></>}
      <Field id="f-phone" label={onWhatsApp ? 'WhatsApp number' : byPhone ? 'Phone' : 'Phone (optional)'} hint={forGuest ? (byPhone ? `You will call ${forGuest} on ${onWhatsApp ? 'WhatsApp at this number. Include the country code' : 'this number'}.` : `So you can reach ${forGuest}.`) : byPhone ? `${hostName} will call you on ${onWhatsApp ? 'WhatsApp at this number. Include the country code' : 'this number'}.` : `So ${hostName} can reach you about this meeting.`} error={errors.phone}>
        <Input id="f-phone" maxLength={20} type="tel" inputMode="tel" autoComplete="tel" value={details.phone} aria-invalid={!!errors.phone} aria-describedby={errors.phone ? 'f-phone-err' : 'f-phone-hint'} onChange={(e) => onChange({ ...details, phone: e.target.value })} />
      </Field>
      <QuestionFields questions={questions} answers={details.answers} errors={errors.answers} onChange={(answers) => onChange({ ...details, answers })} />
      {questions.length > 0 && !noting && !details.notes ? <button type="button" onClick={() => setNoting(true)} className="tap justify-self-start text-[14px] font-medium text-accent-ink hover:underline">Add a note</button> : <Field id="f-notes" label={forGuest ? 'Note for this meeting (optional)' : 'Anything to share before the meeting? (optional)'}>
        <textarea id="f-notes" autoFocus={noting} maxLength={1000} rows={3} placeholder={demo ? PLACEHOLDER.guestNotes : 'For example, what you would like to talk about.'} value={details.notes} onChange={(e) => { setNoting(true); onChange({ ...details, notes: e.target.value }) }} className="w-full rounded-lg border border-input bg-surface px-3 py-2 text-base focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-ink" />
      </Field>}
      {questions.some((q) => !hasChoices(q.type)) && <p className="text-[13px] text-muted-foreground">Please don’t share passwords, ID numbers or medical details here.</p>}
    </div>
  )
}
