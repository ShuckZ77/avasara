import { ChangeLimit } from '@/components/host/ChangeLimit'
import { SummaryRow } from '@/components/host/SummaryRow'
import { googleClientId } from '@/hooks/useGoogle'
import { limitSummary } from '@/lib/change-limit'
import { NOTICE, selectStyle, type RowProps } from '@/lib/meeting-form'

const WINDOW = [7, 14, 30, 60, 90]
const BUFFERS = [0, 5, 10, 15, 30]

/** `limit`: the database can keep a time limit for changes, and the Google sign-in switch (0016). */
export function RulesRow({ v, set, open, onToggle, limit }: RowProps & { limit: boolean }) {
  const notice = v.minNoticeMin ?? 0
  const summary = [
    ...(v.guestGoogle ? ['Google sign-in'] : []), // first: phones cut the end off
    notice ? `${NOTICE.find(([m]) => m === notice)?.[1] ?? `${notice} min`} notice` : 'No notice',
    `${v.windowDays ?? 60} days ahead`,
    ...(limit ? [limitSummary(v.changeNoticeMin)] : []),
  ].join(', ')
  return (
    <SummaryRow id="rules" title="Booking rules" summary={summary} open={open} onToggle={onToggle}>
      <div className="grid gap-4 sm:grid-cols-2">
        {limit && <ChangeLimit v={v} set={set} />}
        <label className="grid gap-1.5 text-[14px] font-medium">Minimum notice
          <select className={selectStyle} value={notice} onChange={(e) => set({ minNoticeMin: Number(e.target.value) })}>
            {NOTICE.map(([m, l]) => <option key={m} value={m}>{l}</option>)}
          </select>
        </label>
        <label className="grid gap-1.5 text-[14px] font-medium">How far ahead
          <select className={selectStyle} value={v.windowDays ?? 60} onChange={(e) => set({ windowDays: Number(e.target.value) })}>
            {WINDOW.map((d) => <option key={d} value={d}>{d} days</option>)}
          </select>
        </label>
        <label className="grid gap-1.5 text-[14px] font-medium">Break before
          <select className={selectStyle} value={v.bufferBeforeMin ?? 0} onChange={(e) => set({ bufferBeforeMin: Number(e.target.value) })}>
            {BUFFERS.map((b) => <option key={b} value={b}>{b ? `${b} min` : 'None'}</option>)}
          </select>
        </label>
        <label className="grid gap-1.5 text-[14px] font-medium">Break after
          <select className={selectStyle} value={v.bufferAfterMin ?? 0} onChange={(e) => set({ bufferAfterMin: Number(e.target.value) })}>
            {BUFFERS.map((b) => <option key={b} value={b}>{b ? `${b} min` : 'None'}</option>)}
          </select>
        </label>
        <label className="grid gap-1.5 text-[14px] font-medium"><span>Most per day <span className="font-normal text-muted-foreground">(this meeting only)</span></span>
          <input type="number" min={1} max={100} placeholder="No limit" value={v.dailyCap ?? ''} onChange={(e) => set({ dailyCap: e.target.value ? Number(e.target.value) : undefined })} className={selectStyle} />
        </label>
        {/* Without a Google client ID guests can't sign in. A switch that is on can always be turned off. */}
        {limit && (googleClientId() || v.guestGoogle) && (
          <div className="sm:col-span-2">
            <label className="flex min-h-11 items-center gap-2.5 text-[14px] font-medium">
              <input type="checkbox" aria-describedby="m-google-hint" checked={!!v.guestGoogle} onChange={(e) => set({ guestGoogle: e.target.checked })} className="size-5 shrink-0 accent-[var(--accent-ink)]" />
              Guests must sign in with Google
            </label>
            <p id="m-google-hint" className="text-[13px] text-muted-foreground">Turn this on if you get fake bookings; some guests will leave instead of signing in.</p>
          </div>
        )}
      </div>
    </SummaryRow>
  )
}
