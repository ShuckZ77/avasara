import { expect, it } from 'vitest'
import { badHours } from '@/data/rules'
import { hoursLine, nextRange, PRESETS, rangeProblem, sortHours } from './hours'

const day = (weekday: number, start: string, end: string) => ({ weekday, start, end })
const plain = (s: string) => s.replace(/\u202f/g, ' ').replace(/[ap]m/g, (m) => m.toUpperCase())
const say = (w: Parameters<typeof hoursLine>[0]) => plain(hoursLine(w))
it('the week in one line', () => {
  expect(say(PRESETS[0].hours)).toBe('Mon to Fri, 9 AM to 5 PM')
  expect(say(PRESETS[2].hours)).toBe('Every day, 10 AM to 6 PM')
  expect(say(PRESETS[3].hours)).toBe('Mon to Fri, 9 AM to 12 PM and 5 PM to 8 PM')
  expect(say([day(1, '09:30', '12:00'), day(3, '09:30', '12:00'), day(4, '09:30', '12:00')])).toBe('Mon, Wed, Thu, 9:30 AM to 12 PM')
  expect(say([day(6, '10:00', '24:00'), day(1, '09:00', '12:00')])).toBe('Mon, 9 AM to 12 PM · Sat, 10 AM to midnight')
  expect(hoursLine([])).toBe('No hours set')
})

it('what does not fit in two lines on a phone becomes "and 2 more"', () => {
  expect(say([...PRESETS[3].hours, day(6, '10:00', '14:00'), day(0, '10:00', '12:00')])).toBe('Mon to Fri, 9 AM to 12 PM and 5 PM to 8 PM, and 2 more')
  expect(say([day(1, '09:00', '12:00'), day(2, '10:00', '12:00'), day(3, '11:00', '12:00'), day(4, '11:30', '12:00')])).toBe('Mon, 9 AM to 12 PM · Tue, 10 AM to 12 PM, and 2 more')
})

it('a day\'s ranges are in order, whatever order they were saved in', () => {
  expect(say([day(6, '10:00', '24:00'), day(1, '14:00', '17:00'), day(1, '09:00', '12:00')])).toBe('Mon, 9 AM to 12 PM and 2 PM to 5 PM, and 1 more')
})

it('sorts by day (Monday first), then by start', () => {
  const mixed = [day(0, '10:00', '12:00'), day(1, '17:00', '20:00'), day(1, '09:00', '12:00')]
  expect(sortHours(mixed)).toEqual([mixed[2], mixed[1], mixed[0]])
  expect(mixed[0].weekday).toBe(0) // not changed in place
})

it('ranges of one day may touch, not overlap', () => {
  expect(badHours([day(1, '09:00', '12:00'), day(1, '12:00', '17:00')])).toBe(false)
  expect(badHours([day(1, '09:00', '12:00'), day(2, '11:00', '17:00')])).toBe(false)
  expect(badHours([day(1, '11:30', '17:00'), day(1, '09:00', '12:00')])).toBe(true)
  expect(badHours([day(1, '09:00', '12:00'), day(1, '09:00', '12:00')])).toBe(true)
  expect(badHours([day(1, '12:00', '12:00')])).toBe(true)
})

it('says what is wrong under the range that starts later', () => {
  const late = day(1, '11:30', '17:00'), early = day(1, '09:00', '12:00')
  expect(plain(rangeProblem([late, early], 0))).toBe('These hours overlap. Start the second after 12:00 PM.')
  expect(rangeProblem([late, early], 1)).toBe('')
  expect(rangeProblem([early, { ...early }], 0)).toBe('')
  expect(rangeProblem([early, { ...early }], 1)).not.toBe('')
  expect(rangeProblem([day(1, '09:00', '24:00'), late], 1)).toBe('These hours overlap.') // nothing fits after midnight
  expect(rangeProblem([day(1, '12:00', '09:00')], 0)).toBe('End must be after start.')
})

it('a new range: one hour later, two hours long, cut at midnight, none from 10 PM', () => {
  expect(nextRange(day(1, '09:00', '12:00'))).toEqual(day(1, '13:00', '15:00'))
  expect(nextRange(day(1, '09:00', '21:30'))).toEqual(day(1, '22:30', '24:00'))
  for (const end of ['22:00', '24:00']) expect(nextRange(day(1, '09:00', end))).toBeNull()
})
