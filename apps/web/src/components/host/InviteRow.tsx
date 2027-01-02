import { GOOGLE_MEET, IN_PERSON, usesOwnLink } from '@core/model.ts'
import { CHANGE_NOTICE_DEFAULT, hoursBefore } from '@core/changes.ts'
import { fillNote, INVITE_NOTE_MAX } from '@core/invite.ts'
import { SummaryRow } from '@/components/host/SummaryRow'
import type { EventTypeInput } from '@/data/store'
import type { RowProps } from '@/lib/meeting-form'

export function InviteRow({ v, set, open, onToggle, hostName, limit }: RowProps & { hostName: string; limit: boolean }) {
  return (
    <SummaryRow id="invite" title="Message in the invite" summary={v.inviteNote?.trim() || 'Standard invite'} open={open} onToggle={onToggle}>
      <label htmlFor="m-note" className="mb-1.5 block text-[14px] font-medium">Your message <span className="font-normal text-muted-foreground">(optional)</span></label>
      <textarea id="m-note" rows={3} maxLength={INVITE_NOTE_MAX} placeholder="Hi {guest}, looking forward to our {meeting}. Please bring your questions." value={v.inviteNote ?? ''} onChange={(e) => set({ inviteNote: e.target.value || undefined })} aria-describedby="m-note-hint" className="w-full rounded-lg border border-input bg-surface px-3 py-2 text-base" />
      <p id="m-note-hint" className="mt-1 text-[13px] text-muted-foreground">{'{guest}, {host} and {meeting} are filled in for you.'}</p>
      <InvitePreview v={v} hostName={hostName} limit={limit ? v.changeNoticeMin ?? CHANGE_NOTICE_DEFAULT : 0} />
    </SummaryRow>
  )
}

/** What the guest gets: Google sends it, Avasara writes the words. */
function InvitePreview({ v, hostName, limit }: { v: EventTypeInput; hostName: string; limit: number }) {
  const meeting = v.title.trim() || 'Your meeting'
  const note = fillNote(v.inviteNote ?? '', { guest: 'Rahul Verma', host: hostName, meeting })
  return (
    <div className="mt-2 rounded-xl border border-line bg-paper p-3 text-[13.5px]">
      <p className="text-[12.5px] text-muted-foreground">Preview. Google emails this if your calendar is connected.</p>
      <p className="mt-1.5 font-semibold break-words">{meeting}: {hostName} and Rahul Verma</p>
      {note && <p className="mt-1.5 break-words whitespace-pre-line">{note}</p>}
      {usesOwnLink(v.meeting) && v.joinLink && <p className="mt-1.5 break-all">Join: {v.joinLink}</p>}
      {v.meeting === IN_PERSON && v.address?.trim() && <p className="mt-1.5 wrap-anywhere whitespace-pre-line">Where: {v.address.trim()}</p>}
      <p className="mt-1.5">Need to change it? <span className="text-accent-ink underline">Reschedule or cancel</span>{limit ? ` up to ${hoursBefore(limit)}.` : ''}</p>
      <p className="mt-1.5">Rahul's notes{v.questions?.length ? ', answers' : ''} and phone, if given.</p>
      <p className="mt-1.5 text-muted-foreground">Google adds the date, {v.meeting === GOOGLE_MEET ? 'the Meet link, ' : ''}and Yes, No and Maybe buttons.</p>
    </div>
  )
}
