import { expect, it } from 'vitest'
import { hoursLine, PRESETS } from './hours'

const day = (weekday: number, start: string, end: string) => ({ weekday, start, end })
const say = (w: Parameters<typeof hoursLine>[0]) => hoursLine(w).replace(/\u202f/g, ' ').replace(/[ap]m/g, (m) => m.toUpperCase())
it('the week in one line', () => {
  expect(say(PRESETS[0].hours)).toBe('Mon to Fri, 9:00 AM–5:00 PM')
  expect(say(PRESETS[2].hours)).toBe('Every day, 10:00 AM–6:00 PM')
  expect(say([day(1, '09:00', '12:00'), day(3, '09:00', '12:00'), day(4, '09:00', '12:00')])).toBe('Mon, Wed, Thu, 9:00 AM–12:00 PM')
  expect(say([day(6, '10:00', '24:00'), day(1, '09:00', '12:00'), day(1, '14:00', '17:00')])).toBe('Mon, 9:00 AM–12:00 PM and 2:00 PM–5:00 PM · Sat, 10:00 AM–12:00 AM')
  expect(say([day(1, '09:00', '12:00'), day(2, '10:00', '12:00'), day(3, '11:00', '12:00')])).toBe('3 days a week, different hours')
  expect(hoursLine([])).toBe('No hours set')
})
