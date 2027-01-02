import type { ReactNode } from 'react'
import { hostCalls, WHATSAPP_CALL, type EventType } from '@core/model.ts'
import { Input } from '@/components/ui/input'
import type { DetailErrors, Details } from '@/lib/guest-details'
import { PLACEHOLDER } from '@/lib/personas'

/** What a guest fills in. Each field's id is "f-" and its name in Details, so a mistake can be focused.
 *  `hostName`: the first name. */
export function GuestFields({ details, onChange, errors, event, hostName, demo, forGuest }: {
  details: Details
  onChange: (d: Details) => void
  errors: DetailErrors
  event: EventType
  hostName: string
  demo: boolean
  /** The host fills this in for someone: their first name. */
  forGuest?: string
}) {
  const byPhone = hostCalls(event.meeting)
  const onWhatsApp = event.meeting === WHATSAPP_CALL
  return (
    <div className="mt-5 grid gap-4">
      <Field id="f-name" label="Name" error={errors.name}>
        <Input id="f-name" maxLength={80} autoComplete="name" value={details.name} aria-invalid={!!errors.name} aria-describedby={errors.name ? 'f-name-err' : undefined} onChange={(e) => onChange({ ...details, name: e.target.value })} placeholder={PLACEHOLDER.guestName} />
      </Field>
      <Field id="f-email" label="Email" hint="For details about this meeting." error={errors.email}>
        <Input id="f-email" maxLength={254} type="email" inputMode="email" autoComplete="email" value={details.email} aria-invalid={!!errors.email} aria-describedby={errors.email ? 'f-email-err' : 'f-email-hint'} onChange={(e) => onChange({ ...details, email: e.target.value })} placeholder={PLACEHOLDER.guestEmail} />
      </Field>
      <Field id="f-phone" label={onWhatsApp ? 'WhatsApp number' : byPhone ? 'Phone' : 'Phone (optional)'} hint={forGuest ? (byPhone ? `You will call ${forGuest} on ${onWhatsApp ? 'WhatsApp at this number. Include the country code' : 'this number'}.` : `So you can reach ${forGuest}.`) : byPhone ? `${hostName} will call you on ${onWhatsApp ? 'WhatsApp at this number. Include the country code' : 'this number'}.` : `So ${hostName} can reach you about this meeting.`} error={errors.phone}>
        <Input id="f-phone" maxLength={20} type="tel" inputMode="tel" autoComplete="tel" value={details.phone} aria-invalid={!!errors.phone} aria-describedby={errors.phone ? 'f-phone-err' : 'f-phone-hint'} onChange={(e) => onChange({ ...details, phone: e.target.value })} />
      </Field>
      <Field id="f-notes" label={forGuest ? 'Note for this meeting (optional)' : 'Anything to share before the call? (optional)'}>
        <textarea id="f-notes" maxLength={1000} rows={3} placeholder={demo ? PLACEHOLDER.guestNotes : 'For example, what you would like to talk about.'} value={details.notes} onChange={(e) => onChange({ ...details, notes: e.target.value })} className="w-full rounded-lg border border-input bg-surface px-3 py-2 text-base focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-ink" />
      </Field>
    </div>
  )
}

function Field({ id, label, hint, error, children }: { id: string; label: string; hint?: string; error?: string; children: ReactNode }) {
  return (
    <div>
      <label htmlFor={id} className="mb-1.5 block text-[14px] font-medium">{label}</label>
      {children}
      {error
        ? <p id={`${id}-err`} className="mt-1.5 text-[13px] text-danger">{error}</p>
        : hint && <p id={`${id}-hint`} className="mt-1.5 text-[13px] text-muted-foreground">{hint}</p>}
    </div>
  )
}
