import { describe, expect, it } from 'vitest'
import { MEETING_PLACES } from '@core/model.ts'
import type { HostBooking } from '@/data/store'
import { badEventType } from '@/data/rules'
import { emailTo, reminderText, shareTexts, whatsAppTo } from './host-messages'
import { MEETING_TEMPLATES } from './meeting-templates'
import { qrMatrix } from './qr'

const b = (o: Partial<HostBooking> = {}): HostBooking => ({
  id: 'b', eventTitle: 'Demo class', durationMin: 30, meeting: 'Google Meet', guestName: 'Rahul Verma', guestEmail: 'rahul@example.com',
  start: new Date('2027-01-04T04:30:00Z'), end: new Date('2027-01-04T05:00:00Z'), status: 'confirmed', createdAt: new Date(0), ...o,
})

describe('messages a host sends', () => {
  it('a reminder has the day, the time with its time zone, and how to meet', () => {
    const t = reminderText(b({ meetUrl: 'https://meet.google.com/abc-defg-hij' }), 'Anita Rao', 'Asia/Kolkata')
    expect(t).toMatch(/^Hi Rahul, a reminder about our Demo class on Monday,? 4 January at 10:00/)
    expect(t).toContain('(India Standard Time)')
    expect(t).toContain('Join here: https://meet.google.com/abc-defg-hij')
    expect(t.endsWith('Anita')).toBe(true)
    expect(reminderText(b({ meeting: 'Online link', joinUrl: 'https://zoom.us/j/1' }), 'A', 'Asia/Kolkata')).toContain('Join here: https://zoom.us/j/1')
    // No link known: a line to fill in, never a promise that the guest already has it.
    for (const meeting of ['Google Meet', 'Online link', 'Zoom']) expect(reminderText(b({ meeting }), 'A', 'Asia/Kolkata')).toContain('Join here: [paste your meeting link]')
    expect(reminderText(b({ meeting: 'WhatsApp call' }), 'A', 'Asia/Kolkata')).toContain("I'll call you on WhatsApp.")
    expect(reminderText(b({ meeting: 'In person' }), 'A', 'Asia/Kolkata')).not.toContain('Join')
    expect(reminderText(b({ meeting: 'In person', address: '12 MG Road, Pune' }), 'A', 'Asia/Kolkata')).toContain('\n\nWhere: 12 MG Road, Pune\n\n')
  })
  it('links keep special characters safe', () => {
    expect(whatsAppTo('+91 98765-43210', 'a & b #1')).toBe('https://wa.me/919876543210?text=a%20%26%20b%20%231')
    expect(emailTo('x@y.io?bcc=evil@z.io', 'Hi', 'a\nb')).toBe('mailto:x%40y.io%3Fbcc%3Devil%40z.io?subject=Hi&body=a%0Ab')
  })
  it('every share text has the link, and the longest link still fits a QR code', () => {
    for (const t of shareTexts('Anita', 'https://x.io/u/anita')) expect(t.text).toContain('https://x.io/u/anita')
    expect(() => qrMatrix(`https://shuckz77.github.io/avasara/#/u/${'a'.repeat(30)}`)).not.toThrow()
  })
  it('every template can be saved as it is', () => {
    for (const t of MEETING_TEMPLATES) {
      expect(badEventType({ ...t, active: true }), t.title).toBe(false)
      expect(MEETING_PLACES).toContain(t.meeting)
    }
  })
})
