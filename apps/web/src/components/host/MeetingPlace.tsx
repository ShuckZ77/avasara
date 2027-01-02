import type { ReactNode, Ref } from 'react'
import { ADDRESS_MAX, hostCalls, IN_PERSON, WHATSAPP_CALL } from '@core/model.ts'
import { cn } from '@/lib/utils'

/** Where a meeting happens: one tap, and for "In person" the address. Setup and the meeting editor share it. */
export function MeetingPlace({ places, meeting, onMeeting, address, children }: {
  places: readonly string[]
  meeting: string
  onMeeting: (m: string) => void
  /** Left out until the database can keep an address (0015). */
  address?: { value: string; onChange: (a: string) => void; missing: boolean; field: Ref<HTMLTextAreaElement> }
  children?: ReactNode
}) {
  return (
    <fieldset>
      <legend className="mb-2 text-[14px] font-medium">Where</legend>
      <div className="flex flex-wrap gap-2">
        {places.map((m) => (
          <button key={m} type="button" aria-pressed={m === meeting} onClick={() => onMeeting(m)}
            className={cn('rounded-full border px-4 py-1.5 pointer-coarse:py-2.5 text-[14px] transition-colors', m === meeting ? 'border-accent-ink bg-action-tint font-semibold' : 'border-line-strong hover:border-gold')}>
            {m}
          </button>
        ))}
      </div>
      {hostCalls(meeting) && <p className="mt-2 text-[13.5px] text-muted-foreground">You call the guest{meeting === WHATSAPP_CALL ? ' on WhatsApp' : ''}. They must leave a phone number when they book.</p>}
      {meeting === IN_PERSON && address && (
        <div className="mt-3">
          <label htmlFor="m-address" className="mb-1.5 block text-[14px] font-medium">Where do you meet?</label>
          <textarea
            id="m-address" ref={address.field} maxLength={ADDRESS_MAX} placeholder="Address, or “I come to you”"
            rows={Math.min(3, address.value.split('\n').length + Math.floor(address.value.length / 40))}
            value={address.value} onChange={(e) => address.onChange(e.target.value)}
            aria-describedby="m-address-hint" aria-invalid={address.missing}
            className="w-full rounded-lg border border-input bg-surface px-3 py-2 text-base"
          />
          <p id="m-address-hint" role={address.missing ? 'alert' : undefined} className={cn('mt-1 text-[13px]', address.missing ? 'text-danger' : 'text-muted-foreground')}>
            {address.missing ? 'Say where you meet, or pick another place.' : 'Only people who book see this. A landmark helps.'}
          </p>
        </div>
      )}
      {children}
    </fieldset>
  )
}
