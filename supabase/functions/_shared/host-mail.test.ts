import { describe, expect, it } from 'vitest'
import { hostMail, mimeRaw } from './host-mail.ts'
import type { SheetBooking } from './sheet-row.ts'

const b: SheetBooking = {
  id: 'b1', status: 'confirmed', start: '2026-12-22T04:30:00Z', end: '2026-12-22T05:00:00Z', timeZone: 'Asia/Kolkata', meeting: 'Intro call',
  guestName: 'Rahul Verma', guestEmail: 'rahul@example.com', guestPhone: '+91 98765 43210', notes: 'Algebra help', meetUrl: 'https://meet.google.com/abc-defg-hij',
  source: null, createdAt: '', updatedAt: '',
}
const SITE = 'https://bookavasara.pages.dev'
const decode = (raw: string) => {
  const bin = atob(raw.replace(/-/g, '+').replace(/_/g, '/'))
  return new TextDecoder().decode(Uint8Array.from(bin, (c) => c.charCodeAt(0)))
}

describe('emails to the host', () => {
  it('new booking: who, when in the host\'s time zone, contact, note, join link and the way back', () => {
    const m = hostMail({ kind: 'new', b }, SITE)
    expect(m.subject).toBe('New booking: Rahul Verma, Tue 22 Dec, 10:00')
    expect(m.text).toContain('When: Tuesday 22 December, 10:00 (India Standard Time)')
    expect(m.text).toContain('Guest: Rahul Verma · rahul@example.com · +91 98765 43210')
    expect(m.text).toContain('Their note: Algebra help')
    expect(m.text).toContain('Join: https://meet.google.com/abc-defg-hij')
    expect(m.text).toContain(`${SITE}/app/bookings`)
    expect(m.text).toContain('https://wa.me/919876543210')
  })
  it('moved and cancelled say so; a cancelled one has no join link', () => {
    expect(hostMail({ kind: 'moved', b }, SITE).subject).toBe('Moved: Rahul Verma, Tue 22 Dec, 10:00')
    const c = hostMail({ kind: 'cancelled', b }, SITE)
    expect(c.subject).toBe('Cancelled: Rahul Verma, Tue 22 Dec, 10:00')
    expect(c.text).toContain('The time is free again')
    expect(c.text).not.toContain('Join:')
  })
  it('a broken calendar connection: what it means, the 48-hour pause, and where to reconnect', () => {
    const m = hostMail({ kind: 'calendar-broken' }, SITE)
    expect(m.text).toContain('48 hours')
    expect(m.text).toContain(`${SITE}/app`)
  })
  it('the raw email: UTF-8 subject and body, base64url, and no way to add a header', () => {
    const raw = mimeRaw('anita@gmail.com', 'New booking: राहुल, Tue', 'Hello राहुल\nLine two')
    expect(raw).toMatch(/^[A-Za-z0-9_-]+$/)
    const msg = decode(raw)
    expect(msg).toContain('To: anita@gmail.com\r\nSubject: =?UTF-8?B?')
    expect(msg).toContain('Content-Type: text/plain; charset="UTF-8"')
    const [, body] = msg.split('\r\n\r\n')
    expect(decode(body.replace(/\r\n/g, '').replace(/\+/g, '-').replace(/\//g, '_'))).toBe('Hello राहुल\r\nLine two')
    expect(() => mimeRaw('anita@gmail.com\r\nBcc: x@y.z', 's', 't')).toThrow()
  })
})
