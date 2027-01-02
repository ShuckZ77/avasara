import type { Ref } from 'react'
import { goodJoinLink } from '@core/invite.ts'
import { ADDRESS_MAX, hostCalls, IN_PERSON, MEETING_PLACES, usesOwnLink, WHATSAPP_CALL } from '@core/model.ts'
import { linkPlace } from '@core/place.ts'
import { Input } from '@/components/ui/input'
import { cn } from '@/lib/utils'

/** Where a meeting happens: one tap, then the address for "In person" or the host's own link. Setup and the meeting editor share it. */
export function MeetingPlace({ meeting, onMeeting, link, onLink, address }: {
  meeting: string
  onMeeting: (m: string) => void
  link: string
  onLink: (l: string) => void
  /** Left out until the database can keep an address (0015). */
  address?: { value: string; onChange: (a: string) => void; missing: boolean; field: Ref<HTMLTextAreaElement> }
}) {
  const good = goodJoinLink(link.trim())
  return (
    <fieldset>
      <legend className="mb-2 text-[14px] font-medium">Where</legend>
      <div className="flex flex-wrap gap-2">
        {MEETING_PLACES.map((m) => {
          const on = m === meeting || (usesOwnLink(m) && usesOwnLink(meeting))
          return (
            <button key={m} type="button" aria-pressed={on} onClick={() => onMeeting(m)}
              className={cn('rounded-full border px-4 py-1.5 pointer-coarse:py-2.5 text-[14px] transition-colors', on ? 'border-accent-ink bg-action-tint font-semibold' : 'border-line-strong hover:border-gold')}>
              {usesOwnLink(m) ? 'Zoom, Teams or other link' : m}
            </button>
          )
        })}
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
      {usesOwnLink(meeting) && (
        <div className="mt-3">
          <label htmlFor="m-link" className="mb-1.5 block text-[14px] font-medium">Your meeting link</label>
          <Input id="m-link" type="url" inputMode="url" maxLength={500} placeholder="https://" value={link} onChange={(e) => onLink(e.target.value)} aria-describedby="m-link-hint" aria-invalid={!!link && !good} />
          <p id="m-link-hint" className={cn('mt-1.5 text-[13px]', link && !good ? 'text-danger' : 'text-muted-foreground')}>
            {link && !good ? 'Use a full link that starts with https://' : 'Only people who book get this link. Everyone gets the same one, so turn on the waiting room.'}
          </p>
          <p role="status" className="mt-1 min-h-5 text-[13px] font-medium">{good && `Guests will see: ${linkPlace(link.trim())}`}</p>
        </div>
      )}
    </fieldset>
  )
}
