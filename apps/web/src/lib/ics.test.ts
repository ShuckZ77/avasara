import { describe, expect, it } from 'vitest'
import { googleCalendarUrl, icsFile } from './ics'

const base = { uid: 'x1', start: new Date('2027-01-04T04:30:00Z'), end: new Date('2027-01-04T05:00:00Z'), title: 'Intro call', description: 'Hello' }

describe('icsFile', () => {
  it('writes a valid single event in UTC', () => {
    const f = icsFile(base)
    expect(f).toContain('BEGIN:VEVENT\r\n')
    expect(f).toContain('DTSTART:20270104T043000Z')
    expect(f).toContain('SUMMARY:Intro call')
  })

  it('cannot be broken by host-written text (line injection)', () => {
    const evil = { ...base, title: 'Call\rATTENDEE:mailto:evil@x.io', description: 'a\r\nb\nc;d,e\u0007' }
    const f = icsFile(evil)
    const lines = f.split('\r\n')
    expect(lines.some((l) => l.startsWith('ATTENDEE'))).toBe(false)
    expect(f).toContain('SUMMARY:Call\\nATTENDEE:mailto:evil@x.io')
    expect(f).toContain('DESCRIPTION:a\\nb\\nc\\;d\\,e')
  })

  it('folds long lines at 75 octets', () => {
    const f = icsFile({ ...base, description: 'x'.repeat(200) })
    for (const line of f.split('\r\n')) expect(new TextEncoder().encode(line).length).toBeLessThanOrEqual(75)
    expect(f).toMatch(/\r\n x/)
  })

  it('carries the address of an in-person meeting, and no LOCATION without one', () => {
    expect(icsFile({ ...base, location: '12 MG Road, Pune\nNext to the temple' })).toContain('\r\nLOCATION:12 MG Road\\, Pune\\nNext to the temple\r\n')
    expect(icsFile(base)).not.toContain('LOCATION')
    expect(new URL(googleCalendarUrl({ ...base, location: '12 MG Road' })).searchParams.get('location')).toBe('12 MG Road')
    expect(googleCalendarUrl(base)).not.toContain('location=')
  })
})
