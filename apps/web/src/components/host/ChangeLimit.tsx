import { CHANGE_NOTICE, CHANGE_NOTICE_DEFAULT, hoursBefore } from '@core/changes.ts'
import { selectStyle, type RowProps } from '@/lib/meeting-form'

/** Until when guests may move or cancel (core/changes.ts), first in "Booking rules". */
export function ChangeLimit({ v, set }: Pick<RowProps, 'v' | 'set'>) {
  return (
    <div className="grid gap-1.5 sm:col-span-2">
      <label htmlFor="m-limit" className="text-[14px] font-medium">Guests can move or cancel until</label>
      <select id="m-limit" aria-describedby="m-limit-hint" className={selectStyle} value={v.changeNoticeMin ?? CHANGE_NOTICE_DEFAULT} onChange={(e) => set({ changeNoticeMin: Number(e.target.value) })}>
        {CHANGE_NOTICE.map((m) => <option key={m} value={m}>{m ? hoursBefore(m) : 'The meeting starts'}</option>)}
      </select>
      <p id="m-limit-hint" className="text-[13px] text-muted-foreground">After this, guests can’t move. They can still tell you they can’t come. You can always do both, and guests see the limit before they book.</p>
    </div>
  )
}
