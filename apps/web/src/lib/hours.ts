import type { WeeklyHours } from '@core/types.ts'

/** One-click weekly hours for the setup wizard and the hours page. */
export const PRESETS: { name: string; hours: WeeklyHours[] }[] = [
  { name: 'Weekdays 9–5', hours: [1, 2, 3, 4, 5].map((weekday) => ({ weekday, start: '09:00', end: '17:00' })) },
  { name: 'Weekday evenings', hours: [1, 2, 3, 4, 5].map((weekday) => ({ weekday, start: '18:00', end: '21:00' })) },
  { name: 'Every day 10–6', hours: [0, 1, 2, 3, 4, 5, 6].map((weekday) => ({ weekday, start: '10:00', end: '18:00' })) },
]
