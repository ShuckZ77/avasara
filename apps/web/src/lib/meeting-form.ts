// What the meeting editor and its rows (components/host/*Row.tsx) share.
import { GOOGLE_MEET } from '@core/model.ts'
import type { EventTypeInput } from '@/data/store'

export const NOTICE = [[0, 'No notice'], [60, '1 hour'], [120, '2 hours'], [240, '4 hours'], [720, '12 hours'], [1440, '1 day'], [2880, '2 days']] as const

export const blankMeeting = (): EventTypeInput => ({ title: '', durationMin: 30, meeting: GOOGLE_MEET, active: true, minNoticeMin: 120, windowDays: 60, bufferBeforeMin: 0, bufferAfterMin: 0 })

/** Every row edits the same draft and can be opened from outside (an error inside it). */
export interface RowProps {
  v: EventTypeInput
  set: (patch: Partial<EventTypeInput>) => void
  open: boolean
  onToggle: () => void
}

export const selectStyle = 'h-10 rounded-lg border border-input bg-surface px-2 text-[14px]'
