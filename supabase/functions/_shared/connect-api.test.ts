import { describe, expect, it } from 'vitest'
import { googleCalendar, type ConnectDeps } from './connect-api.ts'
import { decrypt, encrypt, importKey } from './crypto.ts'
import { APP_CALENDAR_SCOPES, CALENDAR_LIST_SCOPE, CALENDAR_SCOPES } from './google.ts'
import { SHEET_HEADER } from './sheet-row.ts'

const idToken = (o: object) => `x.${btoa(JSON.stringify(o)).replace(/=+$/, '')}.y`
async function setup(tokenReply: Record<string, unknown> & { status?: number }, drive: { trashed?: boolean; tagged?: string | null } = {}) {
  const key = await importKey(btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(32)))))
  const store = new Map<string, string>()
  const saved: Record<string, unknown>[] = []
  const googleCalls: string[] = []
  const broken: string[] = []
  const sheet: { id: string | null } = { id: null }
  const sheetBodies: string[] = []
  const setupMode: { mode: 'primary' | 'avasara'; calendarId: string | null } = { mode: 'primary', calendarId: null }
  const chosen: { now: { email: string | null; ids?: string[] } | null } = { now: { email: 'anita@gmail.com', ids: [] } }
  const deps: ConnectDeps = {
    key,
    google: { clientId: 'cid', clientSecret: 'sec', fetch: (async (u: RequestInfo | URL, init?: RequestInit) => {
      const path = new URL(String(u)).pathname
      googleCalls.push(path)
      const ok = (b: unknown) => new Response(JSON.stringify(b), { status: 200, headers: { 'Content-Type': 'application/json' } })
      if (path === '/v4/spreadsheets') return ok({ spreadsheetId: 'SheetId_0123456789abcdefghij', spreadsheetUrl: 'https://docs.google.com/x', sheets: [{ properties: { sheetId: 0 } }] })
      if (path === '/drive/v3/files') return ok({ files: drive.tagged ? [{ id: drive.tagged }] : [] })
      if (path.startsWith('/drive/v3/files/')) return ok({ id: path.split('/').pop(), trashed: !!drive.trashed })
      if (path.endsWith('/values:batchGet')) return ok({ valueRanges: [{ values: [['booking_id'], ['b1']] }, { values: [SHEET_HEADER] }] })
      if (path.includes('/values')) { sheetBodies.push(String(init?.body ?? '')); return ok({}) }
      if (path.endsWith(':batchUpdate')) return ok({})
      return new Response(JSON.stringify(tokenReply), { status: tokenReply.status ?? 200, headers: { 'Content-Type': 'application/json' } })
    }) as typeof fetch },
    userFromJwt: async (jwt) => (jwt === 'good-session' ? 'host-1' : null),
    saveToken: async (row) => { saved.push(row); store.set(row.host_id, row.enc_refresh) },
    loadToken: async (h) => store.get(h) ?? null,
    markBroken: async (h) => { broken.push(h) },
    deleteToken: async (h) => void store.delete(h),
    decrypt: (v) => decrypt(key, v),
    getSheetId: async () => sheet.id,
    saveSheetId: async (_h, id) => { sheet.id = id },
    bookingsForSheet: async () => [{ id: 'b1', status: 'confirmed', start: '2027-01-04T04:30:00Z', end: '2027-01-04T05:00:00Z', timeZone: 'Asia/Kolkata',
      meeting: 'Intro call', guestName: '=HYPERLINK("x")', guestEmail: 'r@x.io', guestPhone: null, notes: null, meetUrl: null, source: null,
      createdAt: '2027-01-01T00:00:00Z', updatedAt: '2027-01-01T00:00:00Z' }],
    calendarSetup: async () => ({ mode: setupMode.mode, calendarId: setupMode.calendarId, timeZone: 'Asia/Kolkata' }),
    saveAvasaraCalendarId: async (_h, id) => { setupMode.calendarId = id },
    busyCalendars: async () => chosen.now,
    saveBusyCalendars: async (_h, ids) => { chosen.now = { ...chosen.now!, ids } },
  }
  return { deps, store, saved, googleCalls, key, sheet, sheetBodies, setupMode, broken, chosen }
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
    expect(await googleCalendar({ action: 'disconnect' }, 'Bearer good-session', deps)).toMatchObject({ connected: false, revoked: true })
    expect(store.size).toBe(0)
    expect(googleCalls).toContain('/revoke')
  })
  it.each([
    ['Google has trouble', async () => new Response(null, { status: 503 }), false],
    ['Google refuses', async () => new Response('{"error":"invalid_request"}', { status: 400 }), false],
    ['no answer in time', async () => { throw new DOMException('timeout', 'TimeoutError') }, false],
    ['already gone at Google', async () => new Response('{"error":"invalid_token"}', { status: 400 }), true],
  ])('disconnect when %s: our copy is deleted, and the host hears whether Google confirmed', async (_name, answer, revoked) => {
    const { deps, store, key } = await setup({})
    store.set('host-1', await encrypt(key, '1//rt'))
    deps.google.fetch = answer as typeof fetch
    expect(await googleCalendar({ action: 'disconnect' }, 'Bearer good-session', deps)).toMatchObject({ connected: false, revoked })
    expect(store.size).toBe(0)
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

describe('"Update now" on the sheet when Google says no', () => {
  const run = async (status: number, error: string) => {
    const env = await setup({ status, error })
    env.sheet.id = 'Remembered_0123456789abcdef'
    env.store.set('host-1', await encrypt(env.key, '1//rt'))
    return { code: await code(googleCalendar({ action: 'sheet-sync' }, 'Bearer good-session', env.deps)), broken: env.broken }
  }
  it('access removed: the host is told to reconnect, and the connection is marked broken', async () => {
    expect(await run(400, 'invalid_grant')).toEqual({ code: 'AVA-1002', broken: ['host-1'] })
  })
  it('our own secret is wrong: not the host\'s problem, so nobody is told to reconnect', async () => {
    expect(await run(401, 'invalid_client')).toEqual({ code: undefined, broken: [] })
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

describe('choosing which calendars block time', () => {
  const list = [{ id: 'fam@group.calendar.google.com', summary: 'Family', accessRole: 'owner' }, { id: 'ava1@group.calendar.google.com', summary: 'Avasara', accessRole: 'owner' },
    { id: 'hidden@x.io', summary: 'Not for this access', accessRole: 'reader' }]
  const env = async (reply: Record<string, unknown> = {}) => {
    const e = await setup({ access_token: 'once', refresh_token: 'never-kept', scope: CALENDAR_LIST_SCOPE, id_token: idToken({ email: 'Anita@gmail.com' }), ...reply })
    e.store.set('host-1', await encrypt(e.key, '1//rt'))
    Object.assign(e.setupMode, { mode: 'avasara', calendarId: 'ava1@group.calendar.google.com' })
    const rest = e.deps.google.fetch
    e.deps.google.fetch = (async (u: RequestInfo | URL, init?: RequestInit) => {
      const path = new URL(String(u)).pathname
      const ok = (b: unknown) => new Response(JSON.stringify(b), { status: 200 })
      if (path.endsWith('/calendarList')) return ok({ items: list })
      if (path.endsWith('/freeBusy')) return ok({ calendars: { 'hidden@x.io': { errors: [{ reason: 'notFound' }] }, 'deleted@x.io': { errors: [{ reason: 'notFound' }] } } })
      return rest(u, init)
    }) as typeof fetch
    return e
  }
  const ask = (e: Awaited<ReturnType<typeof env>>, body: object, session = 'Bearer good-session') => googleCalendar(body, session, e.deps)
  const CODE = { action: 'list-calendars', code: '4/abcdefghij' }

  it('shows the ones the connection can check, without the Avasara one; the new permission is not stored', async () => {
    const e = await env()
    e.chosen.now!.ids = ['fam@group.calendar.google.com', 'deleted@x.io', 'unlisted@x.io']
    const before = e.store.get('host-1')
    expect(await ask(e, CODE)).toEqual({ calendars: [{ id: 'fam@group.calendar.google.com', name: 'Family', own: true },
      { id: 'unlisted@x.io', name: 'A calendar you chose earlier', own: false }], chosen: ['fam@group.calendar.google.com', 'unlisted@x.io'], account: 'anita@gmail.com' })
    expect(e.saved).toEqual([])
    expect(e.store.get('host-1')).toBe(before)
  })
  it('refuses: signed out, permission not given, another Google account, nothing connected, before migration 0017', async () => {
    expect(await code(ask(await env(), CODE, 'Bearer stolen'))).toBe('AVA-1001')
    expect(await code(ask(await env({ scope: 'openid email' }), CODE))).toBe('AVA-1009')
    expect(await code(ask(await env({ id_token: idToken({ email: 'work@x.io' }) }), CODE))).toBe('AVA-1010')
    for (const now of [null, { email: 'anita@gmail.com' }]) {
      const e = await env(); e.chosen.now = now
      expect(await code(ask(e, CODE))).toBe('AVA-1002')
      expect(await code(ask(e, { action: 'busy-calendars', ids: [] }))).toBe('AVA-1002')
    }
  })
  it('saves the choice, each once; an empty choice means only the main calendar; bad lists are refused', async () => {
    const e = await env()
    const save = (ids: unknown, account = 'anita@gmail.com') => ask(e, { action: 'busy-calendars', ids, account })
    expect(await code(save(['a@x.io'], 'before@x.io'))).toBe('AVA-1010') // connected to another account meanwhile
    expect(await save(['a@x.io', 'b@x.io', 'a@x.io'])).toEqual({ busyCalendars: 2 })
    expect(e.chosen.now!.ids).toEqual(['a@x.io', 'b@x.io'])
    for (const bad of [undefined, 'a@x.io', [1], ['a b'], ['x'.repeat(255)], Array.from({ length: 11 }, (_, i) => `c${i}@x.io`)]) expect(await code(save(bad))).toBe('AVA-2005')
    expect(e.chosen.now!.ids).toHaveLength(2)
    expect(await save([])).toEqual({ busyCalendars: 0 })
  })
})
