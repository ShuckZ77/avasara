import { describe, expect, it } from 'vitest'
import { eventTypeFromRow, eventTypeToRow, type EventTypeRow } from './rows.ts'

const row: EventTypeRow = {
  id: 'e1', host_id: 'h', slug: 'demo', title: 'Demo class', description: null, meeting: 'Google Meet', duration_min: 30, interval_min: null,
  buffer_before_min: 0, buffer_after_min: 0, min_notice_min: 120, window_days: 60, daily_cap: null, active: true, created_at: '2027-01-01T00:00:00.000Z',
}

describe('meeting types before and after migration 0016', () => {
  it('before: the new settings are unknown, and saving names no new column', () => {
    const e = eventTypeFromRow(row)
    expect('changeNoticeMin' in e || 'questions' in e).toBe(false)
    expect(Object.keys(eventTypeToRow(e)).sort()).toEqual(Object.keys(row).sort())
    expect(Object.keys(eventTypeToRow({ ...e, changeNoticeMin: undefined, questions: undefined })).sort()).toEqual(Object.keys(row).sort())
  })
  it('after: read, tidied and written back; "until the start" (0) is not lost', () => {
    const questions = [{ id: 'aaaa', type: 'short', label: 'Which class?', required: true }]
    const e = eventTypeFromRow({ ...row, change_notice_min: 0, questions: [...questions, { id: 'bad' }] })
    expect(e).toMatchObject({ changeNoticeMin: 0, questions })
    expect(eventTypeToRow(e)).toMatchObject({ change_notice_min: 0, questions })
  })
})
