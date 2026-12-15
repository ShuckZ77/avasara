import { describe, expect, it } from 'vitest'
import { weeksToShow, zoneCity } from './format'

describe('weeksToShow', () => {
  it('reaches the last bookable day for every "How far ahead" choice (90 days used to stop at 8 weeks)', () => {
    for (const days of [7, 14, 30, 60, 90, 365]) {
      const lastShown = weeksToShow(days) * 7 - 1 // days after today
      expect(lastShown, `${days} days`).toBeGreaterThanOrEqual(days)
      expect(lastShown - days).toBeLessThan(7) // and no whole empty week at the end
    }
  })
  it('old zone names read as today', () => expect(zoneCity('Asia/Calcutta')).toBe('Kolkata'))
})
