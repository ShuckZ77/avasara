import { describe, expect, it } from 'vitest'
import { googleCalendar, type ConnectDeps } from './connect-api.ts'
import { decrypt, importKey } from './crypto.ts'
import { APP_CALENDAR_SCOPES, CALENDAR_SCOPES, MAIL_SCOPE } from './google.ts'

const idToken = (o: object) => `x.${btoa(JSON.stringify(o)).replace(/=+$/, '')}.y`
async function setup(tokenReply: Record<string, unknown>, drive: { trashed?: boolean; tagged?: string | null } = {}) {
  const key = await importKey(btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(32)))))
  const store = new Map<string, string>()
  const saved: Record<string, unknown>[] = []
  const googleCalls: string[] = []
  const sheet: { id: string | null } = { id: null }
  const sheetBodies: string[] = []
  const mail = new Map<string, { enc: string; email: string; notify: boolean }>()
  const setupMode: { mode: 'primary' | 'avasara'; calendarId: string | null } = { mode: 'primary', calendarId: null }
  const deps: ConnectDeps = {
    key,
    google: { clientId: 'cid', clientSecret: 'sec', fetch: (async (u: RequestInfo | URL, init?: RequestInit) => {
      const path = new URL(String(u)).pathname
      googleCalls.push(path)
      const ok = (b: unknown) => new Response(JSON.stringify(b), { status: 200, headers: { 'Content-Type': 'application/json' } })
      if (path === '/v4/spreadsheets') return ok({ spreadsheetId: 'SheetId_0123456789abcdefghij', spreadsheetUrl: 'https://docs.google.com/x', sheets: [{ properties: { sheetId: 0 } }] })
      if (path === '/drive/v3/files') return ok({ files: drive.tagged ? [{ id: drive.tagged }] : [] })
      if (path.startsWith('/drive/v3/files/')) return ok({ id: path.split('/').pop(), trashed: !!drive.trashed })
      if (path.endsWith('/values:batchGet')) return ok({ valueRanges: [{ values: [['booking_id'], ['b1']] }, { values: [['host_notes']] }] })
      if (path.includes('/values')) { sheetBodies.push(String(init?.body ?? '')); return ok({}) }
      if (path.endsWith(':batchUpdate')) return ok({})
      return new Response(JSON.stringify(tokenReply), { status: 200, headers: { 'Content-Type': 'application/json' } })
    }) as typeof fetch },
    userFromJwt: async (jwt) => (jwt === 'good-session' ? 'host-1' : null),
    saveToken: async (row) => { saved.push(row); store.set(row.host_id, row.enc_refresh) },
    loadToken: async (h) => store.get(h) ?? null,
    deleteToken: async (h) => void store.delete(h),
    decrypt: (v) => decrypt(key, v),
    getSheetId: async () => sheet.id,
    saveSheetId: async (_h, id) => { sheet.id = id },
    bookingsForSheet: async () => [{ id: 'b1', status: 'confirmed', start: '2027-01-04T04:30:00Z', end: '2027-01-04T05:00:00Z', timeZone: 'Asia/Kolkata',
      meeting: 'Intro call', guestName: '=HYPERLINK("x")', guestEmail: 'r@x.io', guestPhone: null, notes: null, meetUrl: null, source: null,
      createdAt: '2027-01-01T00:00:00Z', updatedAt: '2027-01-01T00:00:00Z' }],
    loadMail: async (h) => (mail.has(h) ? { enc: mail.get(h)!.enc, email: mail.get(h)!.email } : null),
    saveMail: async (row) => { mail.set(row.host_id, { enc: row.enc_refresh, email: row.google_email, notify: true }) },
    setMailNotify: async (h, on) => { mail.get(h)!.notify = on },
    deleteMail: async (h) => void mail.delete(h),
    calendarSetup: async () => ({ mode: setupMode.mode, calendarId: setupMode.calendarId, timeZone: 'Asia/Kolkata' }),
    saveAvasaraCalendarId: async (_h, id) => { setupMode.calendarId = id },
  }
  return { deps, store, saved, googleCalls, key, sheet, sheetBodies, mail, setupMode }
}
const code = async (p: Promise<unknown>) => { try { await p } catch (e) { return (e as { code?: string }).code } return 'ok' }

describe('connect Google Calendar (server)', () => {
  it('stores ONLY the encrypted refresh token, for the signed-in host', async () => {
    const { deps, saved, key } = await setup({ access_token: 'at', refresh_token: '1//rt', scope: ['openid', ...CALENDAR_SCOPES].join(' '), id_token: idToken({ email: 'anita@gmail.com' }) })
    expect(await googleCalendar({ action: 'connect', code: '4/abcdefghij' }, 'Bearer good-session', deps)).toEqual({ connected: true, email: 'anita@gmail.com', calendar: true, sheetId: null })
    expect(saved[0]).toMatchObject({ host_id: 'host-1', google_email: 'anita@gmail.com' })
    expect(JSON.stringify(saved)).not.toContain('1//rt')
    expect(await decrypt(key, String(saved[0].enc_refresh))).toBe('1//rt')
  })
  it('keeps the saved address when Google sends none (no openid in the grant)', async () => {
    const { deps, saved } = await setup({ access_token: 'at', refresh_token: '1//rt', scope: CALENDAR_SCOPES.join(' ') })
    await googleCalendar({ action: 'connect', code: '4/abcdefghij' }, 'Bearer good-session', deps)
    expect(saved[0]).not.toHaveProperty('google_email')
  })
  it('refuses: no session, a bad code, a missing permission (box unticked), no refresh token', async () => {
    const full = { access_token: 'at', refresh_token: 'r', scope: CALENDAR_SCOPES.join(' ') }
    expect(await code(googleCalendar({ action: 'connect', code: '4/abcdefghij' }, null, (await setup(full)).deps))).toBe('AVA-1001')
    expect(await code(googleCalendar({ action: 'connect', code: '4/abcdefghij' }, 'Bearer stolen', (await setup(full)).deps))).toBe('AVA-1001')
    expect(await code(googleCalendar({ action: 'connect', code: 'x' }, 'Bearer good-session', (await setup(full)).deps))).toBe('AVA-2005')
    expect(await code(googleCalendar({ action: 'connect', code: '4/abcdefghij' }, 'Bearer good-session', (await setup({ ...full, scope: CALENDAR_SCOPES[0] })).deps))).toBe('AVA-1004')
    expect(await code(googleCalendar({ action: 'connect', code: '4/abcdefghij' }, 'Bearer good-session', (await setup({ access_token: 'at', scope: CALENDAR_SCOPES.join(' ') })).deps))).toBe('AVA-1002')
  })
  it('disconnect revokes at Google and deletes our copy', async () => {
    const { deps, store, googleCalls } = await setup({ access_token: 'at', refresh_token: '1//rt', scope: CALENDAR_SCOPES.join(' ') })
    await googleCalendar({ action: 'connect', code: '4/abcdefghij' }, 'Bearer good-session', deps)
    expect(await googleCalendar({ action: 'disconnect' }, 'Bearer good-session', deps)).toMatchObject({ connected: false })
    expect(store.size).toBe(0)
    expect(googleCalls).toContain('/revoke')
  })
  it('sheet: creates "Avasara bookings" once (tagged), copies past bookings (formula-safe), keeps the old key when Google sends none', async () => {
    const all = [...CALENDAR_SCOPES, 'https://www.googleapis.com/auth/drive.file'].join(' ')
    const first = await setup({ access_token: 'at', refresh_token: '1//rt', scope: CALENDAR_SCOPES.join(' ') })
    await googleCalendar({ action: 'connect', code: '4/abcdefghij' }, 'Bearer good-session', first.deps)
    const before = first.store.get('host-1')
    const { deps: d2, sheet, sheetBodies, googleCalls } = await setup({ access_token: 'at2', scope: all })
    Object.assign(first.deps, { google: d2.google, getSheetId: d2.getSheetId, saveSheetId: d2.saveSheetId })
    const r = await googleCalendar({ action: 'connect', code: '4/abcdefghij', features: ['sheet'] }, 'Bearer good-session', first.deps)
    expect(r).toMatchObject({ connected: true, calendar: true, sheetId: 'SheetId_0123456789abcdefghij' })
    expect(sheet.id).toBe('SheetId_0123456789abcdefghij')
    expect(first.store.get('host-1')).toBe(before) // no new refresh token from Google: the stored one is kept
    expect(sheetBodies.join(' ')).toContain("'=HYPERLINK")
    expect(googleCalls).toContain('/drive/v3/files/SheetId_0123456789abcdefghij') // tagged for later reconnects
    expect(await code(googleCalendar({ action: 'connect', code: '4/abcdefghij', features: ['sheet'] }, 'Bearer good-session', (await setup({ access_token: 'a', refresh_token: 'r', scope: CALENDAR_SCOPES.join(' ') })).deps))).toBe('AVA-1004')
  })

  it('reconnect: always the same sheet (remembered, else the tagged one even if renamed), synced without duplicates; new only if none', async () => {
    const all = [...CALENDAR_SCOPES, 'https://www.googleapis.com/auth/drive.file'].join(' ')
    const run = async (o: { remembered: string | null; trashed?: boolean; tagged: string | null }) => {
      const env = await setup({ access_token: 'at', refresh_token: 'r', scope: all }, o)
      env.sheet.id = o.remembered
      await googleCalendar({ action: 'connect', code: '4/abcdefghij', features: ['sheet'] }, 'Bearer good-session', env.deps)
      return env
    }
    const kept = await run({ remembered: 'Remembered_0123456789abcdef', tagged: 'Tagged_0123456789abcdefghij' })
    expect(kept.sheet.id).toBe('Remembered_0123456789abcdef')
    expect(kept.googleCalls).not.toContain('/v4/spreadsheets') // nothing created
    const binned = await run({ remembered: 'Remembered_0123456789abcdef', trashed: true, tagged: 'Tagged_0123456789abcdefghij' })
    expect(binned.sheet.id).toBe('Tagged_0123456789abcdefghij')
    const fresh = await run({ remembered: null, tagged: null })
    expect(fresh.sheet.id).toBe('SheetId_0123456789abcdefghij')
    expect(fresh.googleCalls).toContain('/v4/spreadsheets')
    // A found sheet that already has the booking: rewritten in place, not appended again.
    expect(kept.sheetBodies.some((b) => b.includes('"data"'))).toBe(true)
    expect(kept.googleCalls.some((c) => c.endsWith(':append'))).toBe(false)
  })
})

describe('booking emails: their own Google key', () => {
  const MAIL_REPLY = { access_token: 'at', refresh_token: 'rt-mail', scope: `openid email ${MAIL_SCOPE}`, id_token: idToken({ email: 'anita@gmail.com' }) }
  it('turning on stores a separate, encrypted key and the address to send to; off and on only pause', async () => {
    const { deps, mail, store } = await setup(MAIL_REPLY)
    expect(await googleCalendar({ action: 'mail-connect', code: 'code-0123456789' }, 'Bearer good-session', deps)).toEqual({ mail: { connected: true, notify: true, email: 'anita@gmail.com' } })
    expect(store.size).toBe(0) // the calendar's key is untouched
    const m = mail.get('host-1')!
    expect(m.enc).not.toContain('rt-mail')
    expect(await decrypt(deps.key, m.enc)).toBe('rt-mail')
    expect(await googleCalendar({ action: 'mail-off' }, 'Bearer good-session', deps)).toMatchObject({ mail: { notify: false } })
    expect(mail.get('host-1')?.enc).toBe(m.enc) // kept, so turning on again needs no new key
    expect(await googleCalendar({ action: 'mail-on' }, 'Bearer good-session', deps)).toMatchObject({ mail: { notify: true } })
  })
  it('refuses a missing permission or address, no new key, and unknown hosts', async () => {
    expect(await code(googleCalendar({ action: 'mail-connect', code: 'code-0123456789' }, 'Bearer good-session', (await setup({ ...MAIL_REPLY, scope: 'openid email' })).deps))).toBe('AVA-1007')
    expect(await code(googleCalendar({ action: 'mail-connect', code: 'code-0123456789' }, 'Bearer good-session', (await setup({ ...MAIL_REPLY, id_token: undefined })).deps))).toBe('AVA-1007')
    expect(await code(googleCalendar({ action: 'mail-connect', code: 'code-0123456789' }, 'Bearer good-session', (await setup({ ...MAIL_REPLY, refresh_token: undefined })).deps))).toBe('AVA-1008')
    expect(await code(googleCalendar({ action: 'mail-on' }, 'Bearer good-session', (await setup(MAIL_REPLY)).deps))).toBe('AVA-1002')
    expect(await code(googleCalendar({ action: 'mail-connect', code: 'code-0123456789' }, 'Bearer bad', (await setup(MAIL_REPLY)).deps))).toBe('AVA-1001')
  })
  it('disconnecting Google removes the email key too (Google revokes everything at once)', async () => {
    const { deps, mail } = await setup(MAIL_REPLY)
    await googleCalendar({ action: 'mail-connect', code: 'code-0123456789' }, 'Bearer good-session', deps)
    await googleCalendar({ action: 'disconnect' }, 'Bearer good-session', deps)
    expect(mail.size).toBe(0)
  })
})

describe('Avasara calendar mode', () => {
  it('asks for the non-sensitive calendar permission, makes the calendar once, and reuses it on reconnect', async () => {
    const reply = { access_token: 'at', refresh_token: 'rt', scope: APP_CALENDAR_SCOPES.join(' '), id_token: idToken({ email: 'anita@gmail.com' }) }
    const { deps, setupMode } = await setup(reply)
    setupMode.mode = 'avasara'
    // Google's "create calendar" call, answered the way Google does, and counted.
    const realFetch = deps.google.fetch
    let made = 0
    deps.google.fetch = (async (u: RequestInfo | URL, init?: RequestInit) => {
      if (new URL(String(u)).pathname !== '/calendar/v3/calendars') return realFetch(u, init)
      made++
      return new Response(JSON.stringify({ id: 'cal1234@group.calendar.google.com' }), { status: 200, headers: { 'Content-Type': 'application/json' } })
    }) as typeof fetch
    const r = await googleCalendar({ action: 'connect', code: 'code-0123456789', features: ['calendar'] }, 'Bearer good-session', deps)
    expect(r).toMatchObject({ connected: true, calendar: true })
    expect(setupMode.calendarId).toBe('cal1234@group.calendar.google.com')
    // Reconnect: the calendar is kept, not made again.
    await googleCalendar({ action: 'connect', code: 'code-0123456789', features: ['calendar'] }, 'Bearer good-session', deps)
    expect(made).toBe(1)
    expect(setupMode.calendarId).toBe('cal1234@group.calendar.google.com')
  })
  it('in Avasara mode the old main-calendar permission is not enough (Home asks to reconnect)', async () => {
    const { deps, setupMode } = await setup({ access_token: 'at', refresh_token: 'rt', scope: CALENDAR_SCOPES.join(' '), id_token: idToken({ email: 'a@gmail.com' }) })
    setupMode.mode = 'avasara'
    expect(await code(googleCalendar({ action: 'connect', code: 'code-0123456789', features: ['calendar'] }, 'Bearer good-session', deps))).toBe('AVA-1004')
  })
})
