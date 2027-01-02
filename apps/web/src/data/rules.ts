// Input rules shared by every DataStore adapter, so local and cloud modes accept exactly the same things.
// The database repeats the hard limits as CHECK constraints (0001_init.sql); these give friendly errors first.
import { ADDRESS_MAX, handleProblem, usesOwnLink } from '@core/model.ts'
import { goodJoinLink, INVITE_NOTE_MAX } from '@core/invite.ts'
import { CHANGE_NOTICE } from '@core/changes.ts'
import { questionProblem, QUESTIONS_MAX } from '@core/questions.ts'
import type { WeeklyHours } from '@core/types.ts'
import type { EventTypeInput, ProfileInput, SetupInput } from './store'

/** A URL-safe slug for a meeting title, unique among `taken`. */
export function slugFor(title: string, taken: string[]): string {
  const base = title.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 50) || 'meeting'
  let slug = base
  for (let n = 2; taken.includes(slug); n++) slug = `${base}-${n}`
  return slug
}

export const badHours = (weekly: WeeklyHours[]) =>
  weekly.length === 0 || weekly.length > 50 || weekly.some((w) => !(w.end > w.start) || w.weekday < 0 || w.weekday > 6)
  || weekly.some((a, i) => weekly.some((b, j) => j > i && a.weekday === b.weekday && a.start < b.end && b.start < a.end)) // touching is fine

export const badSetup = (input: SetupInput) =>
  !!handleProblem(input.handle.trim().toLowerCase()) || input.name.trim().length < 2 || badHours(input.weekly)
  || !input.firstEvent.title.trim() || input.firstEvent.durationMin <= 0

export const badProfile = (input: ProfileInput) => {
  const name = input.name.trim()
  return !!handleProblem(input.handle.trim().toLowerCase()) || name.length < 2 || name.length > 80 || (input.headline ?? '').length > 120
}

export const badEventType = (input: EventTypeInput) => {
  const title = input.title.trim()
  return !title || title.length > 80 || input.durationMin < 5 || input.durationMin > 480
    || (input.bufferBeforeMin ?? 0) < 0 || (input.bufferAfterMin ?? 0) < 0 || (input.minNoticeMin ?? 0) < 0
    || (input.windowDays ?? 60) < 1 || (input.windowDays ?? 60) > 365 || (input.dailyCap !== undefined && input.dailyCap < 1)
    || (usesOwnLink(input.meeting) && (input.active || !!input.joinLink) && !goodJoinLink(input.joinLink ?? '')) || (input.inviteNote ?? '').length > INVITE_NOTE_MAX
    || (input.address ?? '').length > ADDRESS_MAX
    || (input.changeNoticeMin !== undefined && !(CHANGE_NOTICE as readonly number[]).includes(input.changeNoticeMin))
    || (input.questions ?? []).length > QUESTIONS_MAX || (input.questions ?? []).some((q) => questionProblem(q))
}

export const badDaysOff = (days: string[]) => new Set(days).size > 366 || days.some((d) => !/^\d{4}-\d{2}-\d{2}$/.test(d))
