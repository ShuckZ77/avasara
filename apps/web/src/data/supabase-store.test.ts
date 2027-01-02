// SupabaseStore against the REAL supabase-js client with a fake network: checks the exact requests it sends
// (table, filters, body) and how answers and errors map back. Row-level security itself is tested on real
// Postgres in supabase/migrations/schema.test.ts, and live from outside before each release.
import { createClient } from '@supabase/supabase-js'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { AvasaraError } from '@core/model.ts'
import { cloudConfig } from './config'
import { accountFromRow, SupabaseStore, toAvaError } from './supabase-store'

const URL_ = 'https://testref.supabase.co'
const UID = '00000000-0000-0000-0000-0000000000aa'

/** Small private tables read next to the main request: empty unless a test says otherwise. */
const SIDE = new Set(['meeting_details', 'booking_notes'])
interface Call { method: string; path: string; query: URLSearchParams; body: unknown; headers: Headers }
type Reply = { status?: number; body?: unknown }
type Handler = (c: Call) => Reply | undefined

/** A fake network for supabase-js. `handler` answers each request; unanswered requests fail the test. */
function fakeNetwork(handler: Handler, opts: { offline?: boolean } = {}) {
  const calls: Call[] = []
  const attempts = { n: 0 }
  const fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
    attempts.n++
    if (opts.offline) throw new TypeError('Failed to fetch')
    const url = new URL(String(input instanceof Request ? input.url : input))
    const headers = new Headers(init?.headers)
    const call: Call = {
      method: init?.method ?? 'GET', path: url.pathname.replace(/^\/(rest|functions)\/v1\//, ''), query: url.searchParams,
      body: init?.body ? JSON.parse(String(init.body)) : undefined, headers,
    }
    const r = handler(call) ?? (SIDE.has(call.path) && call.method === 'GET' ? { body: [] } : undefined)
    if (!SIDE.has(call.path) || call.method !== 'GET') calls.push(call)
    if (!r) throw new Error(`unexpected request ${call.method} ${url.pathname}?${url.searchParams}`)
    let body = r.body ?? null
    // .maybeSingle() may ask PostgREST for one object instead of an array.
    if (headers.get('Accept')?.includes('vnd.pgrst.object') && Array.isArray(body)) {
      if (!body.length) return new Response(JSON.stringify({ code: 'PGRST116', message: 'no rows' }), { status: 406 })
      body = body[0]
    }
    return new Response(body === null ? null : JSON.stringify(body), { status: r.status ?? 200, headers: { 'Content-Type': 'application/json' } })
  }
  return { calls, fetch, attempts }
}

/** A stored session, as supabase-js keeps it after Google sign-in (no network needed to read it). */
function signedInStorage() {
  const b64 = (o: object) => btoa(JSON.stringify(o)).replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_')
  const exp = Math.floor(Date.now() / 1000) + 3600
  const jwt = `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({ sub: UID, role: 'authenticated', exp })}.sig`
  const session = {
    access_token: jwt, refresh_token: 'r', token_type: 'bearer', expires_in: 3600, expires_at: exp,
    user: { id: UID, aud: 'authenticated', role: 'authenticated', app_metadata: {}, user_metadata: { full_name: 'Anita Rao' }, created_at: '' },
  }
  const mem = new Map([['sb-testref-auth-token', JSON.stringify(session)]])
  return { getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => void mem.set(k, v), removeItem: (k: string) => void mem.delete(k) }
}

function storeWith(handler: Handler, opts: { signedIn?: boolean; offline?: boolean } = {}) {
  const net = fakeNetwork(handler, opts)
  const storage = opts.signedIn ? signedInStorage() : { getItem: () => null, setItem: () => {}, removeItem: () => {} }
  const store = new SupabaseStore({ url: URL_, key: 'sb_publishable_test' }, {
    makeClient: async () => createClient(URL_, 'sb_publishable_test', {
      global: { fetch: net.fetch as typeof fetch },
      auth: { storage, persistSession: true, autoRefreshToken: false, detectSessionInUrl: false },
    }),
    fetch: net.fetch as typeof fetch,
    retryDelayMs: 1,
  })
  return { store, calls: net.calls, attempts: net.attempts }
}

const eventRow = (o: Partial<Record<string, unknown>> = {}) => ({
  id: 'e1', host_id: UID, slug: 'intro', title: 'Intro call', description: null, meeting: 'Google Meet', duration_min: 30,
  interval_min: null, buffer_before_min: 0, buffer_after_min: 0, min_notice_min: 120, window_days: 60, daily_cap: null,
  active: true, created_at: '2026-12-14T00:00:00Z', ...o,
})
const accountRow = (o: Partial<Record<string, unknown>> = {}) => ({
  id: UID, handle: 'anita', name: 'Anita Rao', headline: null, time_zone: 'Asia/Kolkata', place: null, role: 'host', created_at: '',
  event_types: [eventRow()], availability_weekly: [{ host_id: UID, weekday: 1, start_min: 540, end_min: 1020 }], availability_overrides: [], ...o,
})
const pgError = (status: number, code: string) => ({ status, body: { code, message: code, details: null, hint: null } })

async function code(p: Promise<unknown>) {
  try { await p } catch (e) { return e instanceof AvasaraError ? e.code : String(e) }
  return 'no error'
}

describe('cloudConfig', () => {
  const env = (o: Partial<ImportMetaEnv>) => ({ VITE_DATA_STORE: 'supabase', VITE_SUPABASE_URL: URL_, VITE_SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_x', ...o }) as ImportMetaEnv
  it('is off unless switched on with a URL and a key', () => {
    expect(cloudConfig(env({ VITE_DATA_STORE: 'local' }))).toBeNull()
    expect(cloudConfig(env({ VITE_SUPABASE_PUBLISHABLE_KEY: '' }))).toBeNull()
    expect(cloudConfig(env({ VITE_SUPABASE_URL: `${URL_}/` }))).toEqual({ url: URL_, key: 'sb_publishable_x' })
  })
  it('refuses secret keys and non-Supabase URLs in a browser build', () => {
    expect(() => cloudConfig(env({ VITE_SUPABASE_PUBLISHABLE_KEY: 'sb_secret_x' }))).toThrow(/secret/)
    const serviceJwt = `eyJhbGciOiJIUzI1NiJ9.${btoa(JSON.stringify({ role: 'service_role' }))}.x`
    expect(() => cloudConfig(env({ VITE_SUPABASE_PUBLISHABLE_KEY: serviceJwt }))).toThrow(/service_role/)
    expect(() => cloudConfig(env({ VITE_SUPABASE_URL: 'http://evil.example.com' }))).toThrow(/supabase\.co/)
  })
})

describe('error mapping', () => {
  it('turns database errors into AVA codes', () => {
    expect(toAvaError({ code: '23505' }).code).toBe('AVA-2004')
    expect(toAvaError({ code: '23514' }).code).toBe('AVA-2005')
    expect(toAvaError({ code: '23P01' }).code).toBe('AVA-3001')
    expect(toAvaError({ code: '42501' }).code).toBe('AVA-1001')
    expect(toAvaError({ message: 'TypeError: Failed to fetch' }).code).toBe('AVA-9003')
    expect(toAvaError({ code: 'XX000' }).code).toBe('AVA-9001')
  })
  it('builds the account and decides when setup is complete', () => {
    expect(accountFromRow(accountRow() as never).setupComplete).toBe(true)
    expect(accountFromRow(accountRow({ handle: null }) as never).setupComplete).toBe(false)
    expect(accountFromRow(accountRow({ event_types: [eventRow({ active: false })] }) as never).setupComplete).toBe(false)
  })
})

describe('SupabaseStore (guest side)', () => {
  const pageReply = { profile: { id: UID, handle: 'anita', name: 'Anita Rao', headline: null, place: 'India', time_zone: 'Asia/Kolkata' }, eventTypes: [eventRow()], free: {} as Record<string, string[]> }
  const soon = (h: number) => new Date(Date.now() + h * 3600_000)
  it('reads the public page in one call, without a CORS preflight, next to the database', async () => {
    const net = fakeNetwork((c) => (c.path === 'slots' ? { body: pageReply } : undefined))
    const store = new SupabaseStore({ url: URL_, key: 'k', region: 'ap-northeast-1' }, { fetch: net.fetch as typeof fetch })
    const host = await store.getPublicHost('Anita')
    expect(host?.profile).toMatchObject({ handle: 'anita', name: 'Anita Rao', place: 'India' })
    expect(host?.eventTypes.map((e) => e.slug)).toEqual(['intro'])
    expect(net.calls).toHaveLength(1)
    expect(net.calls[0].body).toMatchObject({ action: 'page', handle: 'anita' })
    expect(net.calls[0].query.get('forceFunctionRegion')).toBe('ap-northeast-1')
    expect([...net.calls[0].headers]).toEqual([['content-type', 'text/plain']]) // anything more triggers a preflight
  })
  it('passes on "booking is paused" from the server', async () => {
    const net = fakeNetwork((c) => (c.path === 'slots' ? { body: { ...pageReply, paused: true } } : undefined))
    expect((await new SupabaseStore({ url: URL_, key: 'k' }, { fetch: net.fetch as typeof fetch }).getPublicHost('anita'))?.paused).toBe(true)
    const open = fakeNetwork((c) => (c.path === 'slots' ? { body: pageReply } : undefined))
    expect((await new SupabaseStore({ url: URL_, key: 'k' }, { fetch: open.fetch as typeof fetch }).getPublicHost('anita'))?.paused).toBeUndefined()
  })
  it('a retry lets Supabase choose the region, in case ours has trouble', async () => {
    let n = 0
    const net = fakeNetwork(() => (n++ ? { body: pageReply } : { status: 503, body: {} }))
    await new SupabaseStore({ url: URL_, key: 'k', region: 'ap-northeast-1' }, { fetch: net.fetch as typeof fetch, retryDelayMs: 1 }).getPublicHost('anita')
    expect(net.calls.map((c) => c.query.get('forceFunctionRegion'))).toEqual(['ap-northeast-1', null])
  })
  it('the first week comes with the page; other weeks, other types and anything after a booking try are asked again', async () => {
    const t = [soon(5), soon(30), soon(24 * 7.5)].map((d) => d.toISOString())
    const { store, calls } = storeWith((c) => (c.path === 'book' ? { status: 409, body: { error: { code: 'AVA-3001' } } } : c.path === 'slots' ? { body: (c.body as { action?: string }).action ? { ...pageReply, free: { intro: t } } : { slots: [] } } : undefined))
    await store.getPublicHost('anita')
    const week = { handle: 'anita', eventSlug: 'intro', from: soon(-5), to: soon(24 * 7 - 5) }
    expect((await store.getFreeSlots(week)).map((d) => d.toISOString())).toEqual(t.slice(0, 2))
    expect(calls).toHaveLength(1)
    await store.getFreeSlots({ ...week, from: week.to, to: soon(24 * 14 - 5) })
    await store.getFreeSlots({ ...week, eventSlug: 'other' })
    expect(calls).toHaveLength(3)
    await code(store.createBooking({ handle: 'anita', eventSlug: 'intro', start: soon(5), guest: { name: 'Ravi', email: 'r@x.io' } }))
    expect(await store.getFreeSlots(week)).toEqual([])
    expect(calls).toHaveLength(5)
  })
  it('uses the call index.html already sent, once, and only for the same link', async () => {
    const early = (body: unknown, status = 200) => ({ handle: 'anita', from: Date.now(), to: Date.now() + 1, reply: Promise.resolve(new Response(JSON.stringify(body), { status })) })
    const { store, calls } = storeWith((c) => (c.path === 'slots' ? { body: pageReply } : undefined))
    window.__avasaraPage = early(pageReply)
    expect((await store.getPublicHost('anita'))?.profile.name).toBe('Anita Rao')
    expect(calls).toHaveLength(0)
    await store.getPublicHost('anita')
    expect(calls).toHaveLength(1)
    window.__avasaraPage = early({}, 500) // it failed: ask again
    expect(await store.getPublicHost('anita')).not.toBeNull()
    expect(calls).toHaveLength(2)
    window.__avasaraPage = early(pageReply)
    await store.getPublicHost('priya')
    expect(calls).toHaveLength(3)
    delete window.__avasaraPage
  })
  it('returns null for an unknown link', async () => {
    expect(await storeWith(() => ({ status: 404, body: { error: { code: 'AVA-2001' } } })).store.getPublicHost('nobody')).toBeNull()
  })
  it('offline: guest reads are tried 3 times, then show AVA-9003', async () => {
    const { store, attempts } = storeWith(() => undefined, { offline: true })
    expect(await code(store.getPublicHost('anita'))).toBe('AVA-9003')
    expect(attempts.n).toBe(3)
  })
  describe('a stalled connection', () => {
    afterEach(() => { vi.useRealTimers() })
    /** Never answers, or (`half`) sends the start of an answer and then nothing. */
    const stalled = (half = false) => {
      const attempts = { n: 0 }
      const until = (s: AbortSignal) => new Promise<never>((_, no) => s.addEventListener('abort', () => no(s.reason)))
      const fetch = (async (_: unknown, init?: RequestInit) => {
        attempts.n++
        return half ? { ok: true, status: 200, json: () => until(init!.signal!) } : until(init!.signal!)
      }) as unknown as typeof globalThis.fetch
      return { attempts, store: new SupabaseStore({ url: URL_, key: 'k' }, { fetch, retryDelayMs: 1 }) }
    }
    it.each([false, true])('reads give up after 10 s a try, 3 tries, then AVA-9003 (answer half sent: %s)', async (half) => {
      vi.useFakeTimers()
      const { store, attempts } = stalled(half)
      const end = code(store.getPublicHost('anita'))
      await vi.advanceTimersByTimeAsync(9_900)
      expect(attempts.n).toBe(1)
      await vi.advanceTimersByTimeAsync(21_000)
      expect(await end).toBe('AVA-9003')
      expect(attempts.n).toBe(3)
    })
    it('a booking waits 25 s and is never sent twice', async () => {
      vi.useFakeTimers()
      const { store, attempts } = stalled()
      let ended = ''
      void code(store.createBooking({ handle: 'anita', eventSlug: 'intro', start: soon(5), guest: { name: 'Ravi', email: 'r@x.io' } })).then((c) => { ended = c })
      await vi.advanceTimersByTimeAsync(24_900)
      expect(ended).toBe('')
      await vi.advanceTimersByTimeAsync(200)
      expect(ended).toBe('AVA-9003')
      expect(attempts.n).toBe(1)
    })
  })
  it('free times come from the slots function, with no key or sign-in (no Supabase library for guests)', async () => {
    const { store, calls } = storeWith((c) => (c.path === 'slots' ? { body: { slots: ['2027-01-04T04:30:00.000Z'] } } : undefined))
    const from = new Date('2027-01-03T18:30:00Z')
    const to = new Date('2027-01-10T18:30:00Z')
    expect(await store.getFreeSlots({ handle: 'anita', eventSlug: 'intro', from, to })).toEqual([new Date('2027-01-04T04:30:00Z')])
    expect(calls[0]).toMatchObject({ method: 'POST', body: { handle: 'anita', eventSlug: 'intro', from: from.toISOString(), to: to.toISOString() } })
    expect(calls[0].headers.get('Authorization')).toBeNull()
  })
  it('booking: receipt with the private token; a taken time is AVA-3001; a server error is never retried', async () => {
    let reply: Reply = { body: { id: 'b1', start: '2027-01-04T04:30:00.000Z', end: '2027-01-04T05:00:00.000Z', token: 'a'.repeat(32) } }
    const { store, calls } = storeWith((c) => (c.path === 'book' ? reply : undefined))
    const input = { handle: 'anita', eventSlug: 'intro', start: new Date('2027-01-04T04:30:00Z'), guest: { name: ' Rahul ', email: 'r@x.io', phone: ' ' } }
    expect(await store.createBooking(input)).toEqual({ id: 'b1', start: new Date('2027-01-04T04:30:00Z'), end: new Date('2027-01-04T05:00:00Z'), cancelToken: 'a'.repeat(32), invited: false })
    expect(calls[0].body).toMatchObject({ guest: { name: 'Rahul', email: 'r@x.io' } })
    expect((calls[0].body as { guest: object }).guest).not.toHaveProperty('phone')
    expect(calls[0].body).not.toHaveProperty('botToken')
    await store.createBooking({ ...input, botToken: 'pass' })
    expect(calls[1].body).toMatchObject({ botToken: 'pass' })
    reply = { status: 429, body: { error: { code: 'AVA-3004' } } }
    expect(await code(store.createBooking(input))).toBe('AVA-3004')
    reply = { status: 429, body: { error: { code: 'AVA-3004', message: 'Try again tomorrow.' } } }
    await expect(store.createBooking(input)).rejects.toThrow('Try again tomorrow.')
    reply = { status: 409, body: { error: { code: 'AVA-3001', message: 'taken' } } }
    expect(await code(store.createBooking(input))).toBe('AVA-3001')
    reply = { status: 500, body: { error: { code: 'AVA-9001' } } }
    const before = calls.length
    expect(await code(store.createBooking(input))).toBe('AVA-9001')
    expect(calls.length - before).toBe(1)
  })
  it('a guest\'s Google sign-in goes to `book`; the host books for a guest through host-actions, with their own session', async () => {
    const reply = { body: { id: 'b1', start: '2027-01-04T04:30:00Z', end: '2027-01-04T05:00:00Z', token: 'a'.repeat(32), invited: false } }
    const input = { handle: 'anita', eventSlug: 'intro', start: new Date('2027-01-04T04:30:00Z'), guest: { name: 'Rahul', email: 'r@x.io', credential: 'h.p.s' } }
    const guest = storeWith((c) => (c.path === 'book' ? reply : undefined))
    await guest.store.createBooking(input)
    expect(guest.calls[0].body).toMatchObject({ guest: { credential: 'h.p.s' } })
    expect(guest.calls[0].headers.get('Authorization')).toBeNull()
    expect(await code(guest.store.createBooking({ ...input, asHost: true }))).toBe('AVA-1001') // no session, nothing sent
    expect(guest.calls).toHaveLength(1)

    const host = storeWith((c) => (c.path === 'host-actions' ? reply : undefined), { signedIn: true })
    expect((await host.store.createBooking({ ...input, asHost: true, source: 'host' })).id).toBe('b1')
    expect(host.calls[0]).toMatchObject({ path: 'host-actions', body: { action: 'host-book', handle: 'anita', eventSlug: 'intro' } })
    expect(host.calls[0].headers.get('Authorization')).toMatch(/^Bearer /)
  })
  it('manage link: a malformed token is refused without a request; actions go to the manage function', async () => {
    const view = { id: '00000000-0000-4000-8000-000000000001', hostName: 'Anita', hostHandle: 'anita', hostTimeZone: 'Asia/Kolkata', eventSlug: 'intro',
      eventTitle: 'Intro', durationMin: 30, meeting: 'Meet', start: '2027-01-04T04:30:00.000Z', end: '2027-01-04T05:00:00.000Z', status: 'cancelled' }
    const { store, calls } = storeWith((c) => (c.path === 'manage' ? { body: view } : undefined))
    expect(await code(store.getGuestBooking(view.id, 'not-a-token'))).toBe('AVA-3006')
    expect(calls).toHaveLength(0)
    await store.guestCancel(view.id, 'b'.repeat(32))
    expect(calls[0].body).toEqual({ action: 'cancel', id: view.id, token: 'b'.repeat(32) })
    expect((await store.getGuestBooking(view.id, 'b'.repeat(32))).start).toEqual(new Date('2027-01-04T04:30:00Z'))
  })
})

describe('SupabaseStore (host side)', () => {
  it('signed out: no host, and host actions ask to sign in', async () => {
    const { store } = storeWith(() => undefined)
    expect(await store.currentHost()).toBeNull()
    expect(await code(store.saveHours([{ weekday: 1, start: '09:00', end: '17:00' }]))).toBe('AVA-1001')
  })

  it('first sign-in creates the profile once (ON CONFLICT DO NOTHING), then loads the account in one request', async () => {
    let created = false
    const { store, calls } = storeWith((c) => {
      if (c.path === 'profiles' && c.method === 'GET') return { body: created ? [accountRow({ handle: null, event_types: [], availability_weekly: [] })] : [] }
      if (c.path === 'profiles' && c.method === 'POST') { created = true; return { status: 201 } }
    }, { signedIn: true })
    const host = await store.currentHost()
    expect(host?.profile.name).toBe('Anita Rao')
    expect(host?.setupComplete).toBe(false)
    const insert = calls.find((c) => c.method === 'POST')!
    expect(insert.body).toMatchObject({ id: UID, name: 'Anita Rao' })
    expect(insert.headers.get('Prefer')).toContain('resolution=ignore-duplicates')
    expect(calls[0].query.get('select')).toContain('event_types(')
    expect(calls[0].headers.get('Authorization')).toMatch(/^Bearer ey/)
  })

  it('setup finishes in ONE database call (all or nothing)', async () => {
    const { store, calls } = storeWith((c) => {
      if (c.path === 'rpc/complete_setup') return { status: 204 }
      if (c.path === 'profiles') return { body: [accountRow()] }
    }, { signedIn: true })
    const host = await store.completeSetup({
      name: ' Anita Rao ', handle: 'Anita', timeZone: 'Asia/Kolkata', weekly: [{ weekday: 1, start: '09:00', end: '17:00' }],
      firstEvent: { title: 'Intro call', durationMin: 30, meeting: 'Google Meet' },
    })
    expect(host.setupComplete).toBe(true)
    expect(calls.find((c) => c.path === 'rpc/complete_setup')?.body).toMatchObject({
      // 'intro-call' is free (the account's existing meeting is 'intro'); hours sent as minutes.
      p_handle: 'anita', p_name: 'Anita Rao', p_event_slug: 'intro-call', p_weekly: [{ weekday: 1, start_min: 540, end_min: 1020 }],
    })
    expect(calls.filter((c) => c.path === 'rpc/complete_setup')).toHaveLength(1)
  })

  it('setup again after pausing everything: the new meeting gets a slug that does not clash', async () => {
    const { store, calls } = storeWith((c) => {
      if (c.path === 'rpc/complete_setup') return { status: 204 }
      if (c.path === 'profiles') return { body: [accountRow({ event_types: [eventRow({ slug: 'intro-call', active: false })] })] }
    }, { signedIn: true })
    await store.completeSetup({
      name: 'Anita Rao', handle: 'anita', timeZone: 'Asia/Kolkata', weekly: [{ weekday: 1, start: '09:00', end: '17:00' }],
      firstEvent: { title: 'Intro call', durationMin: 30, meeting: 'Google Meet' },
    })
    expect(calls.find((c) => c.path === 'rpc/complete_setup')?.body).toMatchObject({ p_event_slug: 'intro-call-2' })
  })

  it('sign out offline still forgets the session in this browser', async () => {
    const { store } = storeWith(() => undefined, { signedIn: true }) // every request fails (no handler)
    await store.signOut()
    expect(await store.currentHost()).toBeNull()
  })

  it('alerts on this device go through host-actions as the signed-in host', async () => {
    const { store, calls } = storeWith((c) => (c.path === 'host-actions' ? { body: (c.body as { action: string }).action === 'push-test' ? { sent: true } : { key: 'k', on: true, others: 0 } } : undefined), { signedIn: true })
    expect(await store.push.status()).toEqual({ key: 'k', on: true, others: 0 })
    await store.push.add({ endpoint: 'https://push/1', expirationTime: null, keys: { p256dh: 'p', auth: 'a' } })
    await store.push.remove('https://push/1')
    expect(await store.push.test('https://push/1')).toBe(true)
    expect(calls.map((c) => c.body)).toEqual([{ action: 'push-status' }, { action: 'push-add', endpoint: 'https://push/1', p256dh: 'p', auth: 'a' },
      { action: 'push-remove', endpoint: 'https://push/1' }, { action: 'push-test', endpoint: 'https://push/1' }])
    expect(calls[0].headers.get('Authorization')).toMatch(/^Bearer /)
  })

  it('a taken link name shows AVA-2004; bad input never reaches the database', async () => {
    const { store, calls } = storeWith((c) => (c.path === 'profiles' && c.method === 'PATCH' ? pgError(409, '23505') : undefined), { signedIn: true })
    expect(await code(store.saveProfile({ name: 'Anita Rao', handle: 'priya', timeZone: 'Asia/Kolkata' }))).toBe('AVA-2004')
    expect(await code(store.saveProfile({ name: 'A', handle: 'anita', timeZone: 'Asia/Kolkata' }))).toBe('AVA-2005')
    expect(calls.filter((c) => c.method === 'PATCH')).toHaveLength(1)
  })

  it('a link name is checked one at a time by the database; before 0015 the old list is asked', async () => {
    let after = true, taken: boolean | { id: string } = true
    const { store, calls } = storeWith((c) => {
      if (c.path === 'rpc/handle_taken') return after ? { body: taken } : pgError(404, 'PGRST202')
      if (c.path === 'public_profiles') return { body: taken ? [taken] : [] }
    }, { signedIn: true })
    expect(await store.isHandleAvailable('Cara')).toBe(false)
    expect(calls).toHaveLength(1)
    expect(calls[0].body).toEqual({ p_handle: 'cara' })
    taken = false
    expect(await store.isHandleAvailable('cara')).toBe(true)
    after = false
    expect(await store.isHandleAvailable('cara')).toBe(true)
    taken = { id: 'someone' }
    expect(await store.isHandleAvailable('cara')).toBe(false)
    taken = { id: UID }
    expect(await store.isHandleAvailable('cara')).toBe(true)
  })

  it('which SQL has been run: asked once per visit, 14 when the function is missing, and trouble is not remembered', async () => {
    const replies: Reply[] = [{ status: 500, body: { code: 'XX000', message: 'x' } }, { body: 15 }]
    const { store, calls } = storeWith((c) => (c.path === 'rpc/schema_version' ? replies.shift() : undefined), { signedIn: true })
    expect(await code(store.schema())).toBe('AVA-9001')
    expect([await store.schema(), await store.schema()]).toEqual([15, 15])
    expect(calls).toHaveLength(2)
    for (const missing of ['PGRST202', '42883']) expect(await storeWith(() => pgError(404, missing), { signedIn: true }).store.schema()).toBe(14)
  })

  it('deleting a meeting type that has bookings pauses it instead', async () => {
    const { store, calls } = storeWith((c) => {
      if (c.path === 'profiles') return { body: [accountRow({ event_types: [eventRow(), eventRow({ id: 'e2', slug: 'deep' })] })] }
      if (c.path === 'event_types' && c.method === 'DELETE') return pgError(409, '23503')
      if (c.path === 'event_types' && c.method === 'PATCH') return { status: 204 }
    }, { signedIn: true })
    await store.deleteEventType('e2')
    expect(calls.find((c) => c.method === 'PATCH')?.body).toEqual({ active: false })
  })

  it("a booking on the host's own link carries that link, and one in person its address, for reminders", async () => {
    const row = (id: string, meeting: string) => ({ id, event_type_id: 'e1', guest_name: 'R', guest_email: 'r@x.io', guest_phone: null, notes: null, start_utc: '2027-01-04T05:00:00Z',
      end_utc: '2027-01-04T05:30:00Z', status: 'confirmed', created_at: '2026-12-14T00:00:00Z', event_types: { title: 'T', duration_min: 30, meeting } })
    let broken = false
    const { store } = storeWith((c) => {
      if (c.path === 'bookings') return { body: [row('b1', 'Online link'), row('b2', 'In person'), row('b3', 'Zoom')] }
      if (c.path === 'meeting_details') return broken ? { status: 500, body: {} } : { body: [{ event_type_id: 'e1', join_link: 'https://zoom.us/j/1', invite_note: null, address: '12 MG Road' }] }
    }, { signedIn: true })
    expect((await store.listMyBookings()).map((b) => [b.joinUrl, b.address])).toEqual([['https://zoom.us/j/1', undefined], [undefined, '12 MG Road'], ['https://zoom.us/j/1', undefined]])
    broken = true // trouble there must not hide the bookings
    expect(await store.listMyBookings()).toHaveLength(3)
  })
  it('lists bookings with meeting details in one request; cancelling a missing booking is AVA-2007', async () => {
    const { store, calls } = storeWith((c) => {
      if (c.path === 'bookings' && c.method === 'GET') return { body: [{
        id: 'b1', guest_name: 'Rahul', guest_email: 'r@x.io', guest_phone: null, notes: null, start_utc: '2027-01-04T05:00:00Z',
        end_utc: '2027-01-04T05:30:00Z', status: 'confirmed', created_at: '2026-12-14T00:00:00Z', event_types: { title: 'Intro call', duration_min: 30, meeting: 'Google Meet' },
      }] }
      if (c.path === 'host-actions') return { status: 404, body: { error: { code: 'AVA-2007', message: 'That booking was not found.' } } }
    }, { signedIn: true })
    const list = await store.listMyBookings()
    expect(list[0]).toMatchObject({ guestName: 'Rahul', eventTitle: 'Intro call', durationMin: 30 })
    expect(calls.find((c) => c.path === 'bookings')?.query.get('status')).toBe('neq.failed')
    expect(await code(store.cancelBooking('nope'))).toBe('AVA-2007')
    // Through the server (so the Google event goes too), as this host.
    expect(calls.at(-1)).toMatchObject({ path: 'host-actions', body: { action: 'cancel', id: 'nope' } })
    expect(calls.at(-1)?.headers.get('Authorization')).toMatch(/^Bearer ey/)
  })

  describe('after migration 0016', () => {
    const joined = { id: 'b1', event_type_id: 'e1', guest_name: 'Rahul', guest_email: 'r@x.io', guest_phone: null, notes: null, start_utc: '2027-01-04T05:00:00Z', end_utc: '2027-01-04T05:30:00Z', status: 'cancelled', created_at: '2026-12-14T00:00:00Z', event_types: null }
    const list = (version: Reply) => storeWith((c) => c.path === 'rpc/schema_version' ? version
      : c.path === 'bookings' ? { body: [c.query.get('select')!.includes('late_cancel') ? { ...joined, answers: [{ q: 'Class?', a: '9' }], attended: null, late_cancel: true, coming_start: '2027-01-04T05:00:00+00:00' } : joined] } : undefined, { signedIn: true })

    it('asks for answers, marks and late cancels only when the columns are there', async () => {
      expect((await list({ body: 16 }).store.listMyBookings())[0]).toMatchObject({ answers: [{ q: 'Class?', a: '9' }], attended: null, lateCancel: true, saidYes: true })
      for (const version of [{ body: 15 }, pgError(404, 'PGRST202'), { status: 500, body: {} }]) {
        const [b] = await list(version).store.listMyBookings()
        expect(b.guestName).toBe('Rahul')
        expect(b).not.toHaveProperty('lateCancel')
        expect(b).not.toHaveProperty('saidYes')
      }
      // The download never leaves something out without saying so.
      expect(await code(list({ status: 500, body: {} }).store.listMyBookings(true))).toBe('AVA-9001')
    })

    it('marks who came; not the host\'s, or not started yet, is AVA-2007', async () => {
      let reply: Reply = { status: 204 }
      const { store, calls } = storeWith((c) => (c.path === 'rpc/mark_attended' ? reply : undefined), { signedIn: true })
      await store.markAttended('b1', null)
      expect(calls[0].body).toEqual({ p_booking: 'b1', p_came: null })
      reply = pgError(500, 'P0002')
      expect(await code(store.markAttended('b1', true))).toBe('AVA-2007')
    })

    it('"Still coming?": links for the host; the guest\'s page asks as a guest and answers for the time it shows', async () => {
      const id = '00000000-0000-4000-8000-000000000001', t = 'a'.repeat(32), start = '2027-01-04T05:00:00.000Z'
      const { store, calls } = storeWith((c) => ({ body: c.path === 'host-actions' ? { links: { [id]: 'https://x.io/c/1#t' } } : { start, end: start, status: 'confirmed', saidYes: true, started: false } }), { signedIn: true })
      expect(await store.comingLinks([id])).toEqual({ [id]: 'https://x.io/c/1#t' })
      expect(calls[0]).toMatchObject({ path: 'host-actions', body: { action: 'coming-links', ids: [id] } })
      expect(await store.coming('yes', id, t, new Date(start))).toMatchObject({ start: new Date(start), saidYes: true })
      expect(calls[1]).toMatchObject({ path: 'manage', body: { action: 'coming-yes', id, token: t, start } })
      await store.coming('get', id, t)
      expect(calls[2].body).toEqual({ action: 'coming-get', id, token: t })
      expect(await code(store.coming('get', id, 'x'))).toBe('AVA-3006') // answered here
      expect(calls).toHaveLength(3)
    })

    it('"I can\'t come" and the answers reach the server; the time limit comes back as a date', async () => {
      const until = '2027-01-03T04:30:00.000Z'
      const view = { id: '00000000-0000-4000-8000-000000000001', start: '2027-01-04T04:30:00.000Z', end: '2027-01-04T05:00:00.000Z', changeUntil: until }
      const { store, calls } = storeWith((c) => ({ body: c.path === 'book' ? { ...view, token: 'a'.repeat(32) } : view }), { signedIn: true })
      const r = await store.createBooking({ handle: 'anita', eventSlug: 'intro', start: new Date(view.start), guest: { name: 'R', email: 'r@x.io', answers: { aaaa: '9' } } })
      expect(r.changeUntil).toEqual(new Date(until))
      expect(calls[0].body).toMatchObject({ guest: { answers: { aaaa: '9' } } })
      expect((await store.getGuestBooking(view.id, 'b'.repeat(32))).changeUntil).toEqual(new Date(until))
      expect((await store.attendingBooking(view.id)).changeUntil).toEqual(new Date(until))
      await store.guestCancel(view.id, 'b'.repeat(32), true)
      expect(calls.at(-1)?.body).toMatchObject({ action: 'cancel', cantCome: true })
      await store.cancelAttending(view.id, true)
      expect(calls.at(-1)?.body).toMatchObject({ action: 'attending-cancel', cantCome: true })
    })
  })

  describe('my data and my account', () => {
    const join = (n: number) => ({ id: `b${n}`, event_type_id: 'e1', guest_name: `Guest ${n}`, guest_email: 'r@x.io', guest_phone: null, notes: null, start_utc: '2026-01-04T05:00:00Z', end_utc: '2026-01-04T05:30:00Z', status: 'confirmed', created_at: '2026-01-01T00:00:00Z', event_types: { title: 'Intro call', duration_min: 30, meeting: 'Google Meet' } })
    it('the download asks for every page of bookings (the database gives 1,000 at a time)', async () => {
      const all = Array.from({ length: 1001 }, (_, i) => join(i))
      const page = (c: Call, rows: unknown[]) => { const from = Number(c.query.get('offset') ?? 0); return { body: rows.slice(from, from + 1000) } }
      const { store, calls } = storeWith((c) => c.path === 'rpc/schema_version' ? { body: 15 } : c.path === 'bookings' ? page(c, all) : c.path === 'booking_notes' ? page(c, [{ booking_id: 'b1000', body: 'Bring the report' }]) : c.path === 'profiles' ? { body: [accountRow()] } : undefined, { signedIn: true })
      const mine = await store.exportMyData()
      expect(mine.host.profile.name).toBe('Anita Rao')
      expect(mine.bookings).toHaveLength(1001)
      expect(mine.bookings.at(-1)).toMatchObject({ guestName: 'Guest 1000', hostNote: 'Bring the report' })
      expect(calls.map((c) => c.query.get('select')).join()).not.toMatch(/hash|token|enc_/)
    })
    it.each(['booking_notes', 'meeting_details'])('the download fails rather than quietly leave out %s', async (broken) => {
      const { store } = storeWith((c) => c.path === broken ? { status: 400, body: {} } : c.path === 'profiles' ? { body: [accountRow()] } : { body: [] }, { signedIn: true })
      expect(await code(store.exportMyData())).toBe('AVA-9001')
    })
    it('delete: the server decides who, then this browser forgets the session', async () => {
      const { store, calls } = storeWith((c) => (c.path === 'host-actions' ? { body: { ok: true, googleRevoked: false } } : { status: 403, body: { code: 'user_not_found' } }), { signedIn: true })
      expect(await store.deleteMyAccount('anita')).toEqual({ googleRevoked: false })
      expect(calls[0]).toMatchObject({ path: 'host-actions', body: { action: 'delete-account', confirm: 'anita' } })
      expect(Object.keys(calls[0].body as object)).toEqual(['action', 'confirm'])
      expect(await store.currentHost()).toBeNull()
    })
    it('delete refused: still signed in, with the words of the server', async () => {
      const { store } = storeWith((c) => (c.path === 'host-actions' ? { status: 409, body: { error: { code: 'AVA-2008', message: 'You have 1 meeting that is not over.' } } } : { body: [accountRow()] }), { signedIn: true })
      await expect(store.deleteMyAccount('anita')).rejects.toMatchObject({ code: 'AVA-2008', message: 'You have 1 meeting that is not over.' })
      expect(await store.currentHost()).not.toBeNull()
    })
    it('another tab after the account is gone: signed out, not "something went wrong"', async () => {
      const { store } = storeWith((c) => (c.method === 'GET' ? { body: [] } : c.path === 'profiles' ? pgError(409, '23503') : { status: 403, body: {} }), { signedIn: true })
      expect(await store.currentHost()).toBeNull()
      expect(await code(store.saveHours([{ weekday: 1, start: '09:00', end: '17:00' }]))).toBe('AVA-1001')
    })
  })

  it("Google's own button: the ID token and the RAW nonce are handed to Supabase; a refusal is AVA-1005", async () => {
    const got: unknown[] = []
    let refuse = false
    const fake = {
      auth: {
        signInWithIdToken: async (args: unknown) => { got.push(args); return { error: refuse ? { message: 'bad nonce' } : null } },
        getSession: async () => ({ data: { session: refuse ? null : { user: { id: UID, user_metadata: {} } } } }),
      },
      from: () => ({ select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: accountRow(), error: null }) }) }) }),
    }
    const store = new SupabaseStore({ url: URL_, key: 'sb_publishable_test' }, { makeClient: async () => fake as never })
    expect((await store.signInWithGoogleIdToken('google-id-token', 'raw-nonce')).profile.handle).toBe('anita')
    expect(got[0]).toEqual({ provider: 'google', token: 'google-id-token', nonce: 'raw-nonce' })
    refuse = true
    expect(await code(store.signInWithGoogleIdToken('x', 'y'))).toBe('AVA-1005')
  })
})

describe('SupabaseStore: own meeting link and invite words', () => {
  const D = { event_type_id: 'e1', join_link: 'https://zoom.us/j/1', invite_note: 'Hi {guest}' }
  const input = { title: 'Call', durationMin: 30, meeting: 'Zoom', active: true, joinLink: 'https://zoom.us/j/1' }
  it('loads them for the host only, and still opens the dashboard if they cannot be read', async () => {
    const ok = storeWith((c) => (c.path === 'meeting_details' ? { body: [D] } : { body: [accountRow()] }), { signedIn: true })
    expect((await ok.store.currentHost())?.eventTypes[0]).toMatchObject({ joinLink: D.join_link, inviteNote: D.invite_note })
    const missing = storeWith((c) => (c.path === 'meeting_details' ? { status: 404, body: { code: 'PGRST205', message: 'no table' } } : { body: [accountRow()] }), { signedIn: true })
    expect((await missing.store.currentHost())?.eventTypes[0].joinLink).toBeUndefined()
  })
  it('saves them in their own table, never in public event_types; a failure leaves no half-made meeting', async () => {
    let fail = false
    const { store, calls } = storeWith((c) => {
      if (c.path === 'profiles') return { body: [accountRow()] }
      if (c.path === 'meeting_details') return c.method === 'GET' ? { body: [] } : fail ? pgError(400, '23514') : { status: 201, body: null }
      return { status: 201, body: null }
    }, { signedIn: true })
    await store.saveEventType(input)
    expect(JSON.stringify(calls.find((c) => c.path === 'event_types')!.body)).not.toMatch(/zoom|join_link|invite_note/)
    expect(calls.find((c) => c.path === 'meeting_details')!.body).toMatchObject({ join_link: 'https://zoom.us/j/1', invite_note: null })
    fail = true
    expect(await code(store.saveEventType(input))).toBe('AVA-2005')
    expect(calls.at(-1)).toMatchObject({ path: 'event_types', method: 'DELETE' })
  })
  it('address of an in-person meeting: kept with the private details, and named only once 0015 has been run', async () => {
    const at = { ...input, meeting: 'In person', joinLink: undefined, address: ' 12 MG Road ' }
    let version: Reply = { body: 15 }
    const make = (rows: object[] = []) => storeWith((c) => {
      if (c.path === 'profiles') return { body: [accountRow({ event_types: [eventRow({ meeting: 'In person' })] })] }
      if (c.path === 'rpc/schema_version') return version
      if (c.path === 'meeting_details' && c.method === 'GET') return { body: rows }
      return { status: 201, body: null }
    }, { signedIn: true })
    const details = (calls: Call[]) => calls.filter((c) => c.path === 'meeting_details').map((c) => c.body)

    const a = make()
    await a.store.saveEventType(at)
    expect(details(a.calls)).toEqual([expect.objectContaining({ join_link: null, invite_note: null, address: '12 MG Road' })])
    expect(JSON.stringify(a.calls.find((c) => c.path === 'event_types')!.body)).not.toMatch(/MG Road|address/)

    const row = { event_type_id: 'e1', join_link: null, invite_note: null, address: '12 MG Road' }
    const b = make([row])
    const mine = (await b.store.currentHost())!.eventTypes[0]
    expect(mine.address).toBe('12 MG Road')
    await b.store.saveEventType({ ...mine, active: true, title: 'New name' }) // unchanged: that table is left alone
    expect(details(b.calls)).toEqual([])
    await b.store.saveEventType({ ...mine, inviteNote: 'Hi' })
    await b.store.saveEventType({ ...mine, inviteNote: 'Hi', meeting: 'Google Meet' }) // no longer in person: the address goes
    expect(details(b.calls)).toMatchObject([{ invite_note: 'Hi', address: '12 MG Road' }, { invite_note: 'Hi', address: null }])

    version = pgError(404, 'PGRST202')
    const c = make()
    await c.store.saveEventType({ ...at, inviteNote: 'Hi' })
    expect(details(c.calls)).toEqual([expect.not.objectContaining({ address: expect.anything() })])
    const d = make()
    await d.store.saveEventType({ ...input, meeting: 'Google Meet', inviteNote: 'Hi' }) // no address anywhere: not even asked
    expect(d.calls.some((x) => x.path === 'rpc/schema_version')).toBe(false)
    expect(Object.keys(details(d.calls)[0] as object)).not.toContain('address')
    expect(await code(d.store.saveEventType({ ...at, address: 'x'.repeat(201) }))).toBe('AVA-2005')
  })
  it('details that could not be read are never taken for empty: a later save keeps them', async () => {
    let down = true
    const row = { event_type_id: 'e1', join_link: null, invite_note: 'Hi', address: '12 MG Road' }
    const { store, calls } = storeWith((c) => {
      if (c.path === 'profiles') return { body: [accountRow({ event_types: [eventRow({ meeting: 'In person' })] })] }
      if (c.path === 'meeting_details' && c.method === 'GET') return down ? { status: 500, body: {} } : { body: [row] }
      return { status: 201, body: null }
    }, { signedIn: true })
    const seen = (await store.currentHost())!.eventTypes[0]
    expect(seen.detailsUnknown).toBe(true)
    const changes = () => calls.filter((c) => c.method !== 'GET').map((c) => `${c.method} ${c.path}`)
    expect(await code(store.saveEventType({ ...seen, title: 'New name' }))).toBe('AVA-9003') // still unknown: nothing is changed
    expect(changes()).toEqual([])
    down = false
    expect((await store.saveEventType({ ...seen, title: 'New name' })).eventTypes[0]).toMatchObject({ address: '12 MG Road', inviteNote: 'Hi' })
    expect(changes()).toEqual(['PATCH event_types'])
  })
  it('refuses an unsafe link before any request', async () => {
    const { store } = storeWith(() => ({ body: [accountRow()] }), { signedIn: true })
    for (const joinLink of ['', 'http://zoom.us/j/1', 'javascript:alert(1)', 'https://zoom.us@evil.io/', 'https://a b.io']) expect(await code(store.saveEventType({ ...input, joinLink })), joinLink).toBe('AVA-2005')
  })
})
