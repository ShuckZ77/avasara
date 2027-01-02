// Ready-made meetings: one tap fills the form, and everything stays editable.
import { GOOGLE_MEET, IN_PERSON, PHONE_CALL, WHATSAPP_CALL } from '@core/model.ts'

export interface MeetingTemplate {
  title: string
  durationMin: number
  meeting: string
  bufferAfterMin?: number
  minNoticeMin?: number
  description?: string
}

/** "Includes 4 hours notice and a 10 minute break." Empty when the template brings neither. */
export function includes({ minNoticeMin: n = 0, bufferAfterMin: gap }: MeetingTemplate): string {
  const days = n >= 1440
  const size = n / (days ? 1440 : 60)
  const parts = [n && `${size} ${days ? 'day' : 'hour'}${size === 1 ? '' : 's'} notice`, gap && `a ${gap} minute break`].filter(Boolean)
  return parts.length ? `Includes ${parts.join(' and ')}.` : ''
}

export const MEETING_TEMPLATES: MeetingTemplate[] = [
  { title: 'Quick chat', durationMin: 15, meeting: WHATSAPP_CALL, minNoticeMin: 60 },
  { title: 'Demo class', durationMin: 30, meeting: GOOGLE_MEET, minNoticeMin: 240, bufferAfterMin: 10, description: 'A short trial lesson, so we can see what you need.' },
  { title: 'Coaching session', durationMin: 60, meeting: GOOGLE_MEET, minNoticeMin: 720, bufferAfterMin: 15 },
  // No health questions here on purpose: the description asks for none.
  { title: 'Doctor visit', durationMin: 15, meeting: IN_PERSON, minNoticeMin: 120, bufferAfterMin: 5, description: 'Please arrive 5 minutes early.' },
  { title: 'Phone consultation', durationMin: 15, meeting: PHONE_CALL, minNoticeMin: 120, bufferAfterMin: 5 },
  { title: 'Product demo', durationMin: 30, meeting: GOOGLE_MEET, minNoticeMin: 240, bufferAfterMin: 10 },
  { title: 'Interview', durationMin: 45, meeting: GOOGLE_MEET, minNoticeMin: 1440, bufferAfterMin: 15 },
]
