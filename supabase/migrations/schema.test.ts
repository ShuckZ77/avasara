// @vitest-environment node
// Runs the real migration SQL in PGlite (Postgres compiled to WebAssembly) and checks the rules
// Supabase will enforce. Developer-only: PGlite is never shipped to users.
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { PGlite } from '@electric-sql/pglite'
import { btree_gist } from '@electric-sql/pglite/contrib/btree_gist'
import { beforeAll, describe, expect, it } from 'vitest'
import { RESERVED_HANDLES } from '../functions/_shared/core/model.ts'

/** Every migration, in order, exactly as Supabase runs them. */
const SQL = ['0001_init.sql', '0002_explicit_grants.sql', '0003_host_actions.sql', '0004_limits_and_hardening.sql', '0005_server_grants.sql', '0006_google_calendar.sql', '0007_google_sheet.sql', '0008_rate_limits.sql', '0009_meeting_details_and_insights.sql', '0010_api_keys.sql', '0011_booking_notes.sql', '0012_booking_emails.sql', '0013_avasara_calendar.sql', '0014_avasara_calendar_for_all.sql', '0015_safety_address_alerts.sql', '0016_questions_changes_marks.sql', '0017_busy_calendars.sql'].map((f) => readFileSync(join(__dirname, f), 'utf8')).join('\n')
const SQL15 = readFileSync(join(__dirname, '0015_safety_address_alerts.sql'), 'utf8')
const SQL16 = readFileSync(join(__dirname, '0016_questions_changes_marks.sql'), 'utf8')
const SQL17 = readFileSync(join(__dirname, '0017_busy_calendars.sql'), 'utf8')
const A = '00000000-0000-0000-0000-00000000000a'
const B = '00000000-0000-0000-0000-00000000000b'
let db: PGlite

/** Minimal stand-ins for what Supabase provides: auth.users, auth.uid(), and the anon/authenticated roles. */
const SUPABASE_STUB = `
  create schema auth;
  create schema extensions;
  create table auth.users (id uuid primary key);
  create function auth.uid() returns uuid language sql stable as
    $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
  create role anon nologin;
  create role authenticated nologin;
  create role service_role nologin bypassrls; -- the server functions (skip RLS, still need grants)
  grant usage on schema public, auth to anon, authenticated;
  grant execute on function auth.uid() to anon, authenticated;
`
/** Projects created before 30 May 2026 grant these roles everything on new tables; our revokes must win.
 *  Newer projects grant nothing; our explicit grants must be enough. The suite runs under both. */
const LEGACY_DEFAULT_GRANTS = `
  alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
  alter default privileges in schema public grant all on sequences to anon, authenticated, service_role;
`
/** Run SQL as a Supabase role (anon = guest, authenticated = signed-in host), then back to the superuser. */
async function as<T>(role: 'anon' | 'authenticated' | 'service_role', uid: string | null, sql: string, params: unknown[] = []) {
  await db.exec(`set role ${role}; select set_config('request.jwt.claim.sub', '${uid ?? ''}', false);`)
  try {
    return await db.query<T>(sql, params)
  } finally {
    await db.exec('reset role;')
  }
}

async function setUp(legacyGrants: boolean) {
  db = new PGlite({ extensions: { btree_gist } })
  await db.exec(SUPABASE_STUB)
  if (legacyGrants) await db.exec(LEGACY_DEFAULT_GRANTS)
  await db.exec(SQL)
  await db.exec(`
    insert into auth.users values ('${A}'), ('${B}');
    insert into public.profiles (id, handle, name) values ('${A}', 'anita', 'Anita Rao'), ('${B}', 'priya', 'Priya Sharma');
    insert into public.event_types (id, host_id, slug, title, duration_min) values
      ('10000000-0000-0000-0000-000000000001', '${A}', 'intro', 'Intro call', 30),
      ('10000000-0000-0000-0000-000000000002', '${B}', 'intro', 'Intro call', 30),
      ('10000000-0000-0000-0000-000000000003', '${B}', 'secret', 'Paused', 30);
    update public.event_types set active = false where slug = 'secret';
  `)
}

const book = (host: string, et: string, start: string, end: string, status = 'confirmed') =>
  db.query(
    `insert into public.bookings (host_id, event_type_id, guest_name, guest_email, start_utc, end_utc, status, manage_token_hash)
     values ($1, $2, 'Rahul Verma', 'rahul@example.com', $3, $4, $5, 'hash')`,
    [host, et, start, end, status],
  )

describe.each([
  ['projects before 30 May 2026 (default grants)', true],
  ['projects after 30 May 2026 (no default grants)', false],
])('schema migrations, %s (real Postgres via PGlite)', (_label, legacyGrants) => {
  beforeAll(() => setUp(legacyGrants), 60_000)

  it('creates all tables with row-level security on', async () => {
    const r = await db.query<{ relname: string; relrowsecurity: boolean }>(
      `select relname, relrowsecurity from pg_class where relnamespace = 'public'::regnamespace and relkind = 'r' order by relname`,
    )
    expect(r.rows.map((x) => x.relname)).toEqual(['api_keys', 'availability_overrides', 'availability_weekly', 'booking_notes', 'bookings', 'event_types', 'events', 'google_tokens', 'meeting_details', 'profiles', 'push_devices', 'rate_limits', 'retired_handles'])
    expect(r.rows.every((x) => x.relrowsecurity)).toBe(true)
  })

  it('meeting links: only their host reads or writes them, guests never; https only', async () => {
    const mine = '10000000-0000-0000-0000-000000000001', theirs = '10000000-0000-0000-0000-000000000002'
    const save = (uid: string, id: string, link: string) => as('authenticated', uid, 'insert into public.meeting_details (event_type_id, join_link) values ($1, $2)', [id, link])
    await save(A, mine, 'https://zoom.us/j/1')
    await expect(save(A, theirs, 'https://zoom.us/j/2')).rejects.toThrow(/foreign key/)
    await expect(as('authenticated', A, `insert into public.meeting_details (event_type_id, host_id) values ('${theirs}', '${B}')`)).rejects.toThrow(/row-level security/)
    await expect(save(B, theirs, 'http://zoom.us')).rejects.toThrow(/check/)
    await expect(save(B, theirs, 'javascript:alert(1)')).rejects.toThrow(/check/)
    expect((await as('authenticated', A, 'select * from public.meeting_details')).rows).toHaveLength(1)
    expect((await as('authenticated', B, 'select * from public.meeting_details')).rows).toHaveLength(0)
    await expect(as('anon', null, 'select * from public.meeting_details')).rejects.toThrow(/permission denied/)
    expect((await as('service_role', null, 'select join_link from public.meeting_details')).rows).toEqual([{ join_link: 'https://zoom.us/j/1' }])
  })

  it('the links between tables that "I\'m attending" names (db.ts) exist', async () => {
    const r = await db.query<{ conname: string }>(`select conname from pg_constraint where conrelid = 'public.bookings'::regclass and contype = 'f' order by conname`)
    expect(r.rows.map((x) => x.conname)).toEqual(['bookings_event_type_id_fkey', 'bookings_host_id_fkey'])
    const src = readFileSync(join(__dirname, '../functions/_shared/db.ts'), 'utf8')
    for (const { conname } of r.rows) expect(src).toContain(`!${conname}(`)
  })

  it('the owner\'s numbers (docs/owner-numbers.sql) run on the real schema and only read', async () => {
    const sql = readFileSync(join(__dirname, '../../docs/owner-numbers.sql'), 'utf8')
    expect(sql).not.toMatch(/\b(insert|update|delete|drop|alter|create|grant)\b/i)
    const r = await db.query<Record<string, unknown>>(sql)
    expect(r.rows).toHaveLength(12)
    expect(Number(r.rows[0].new_hosts)).toBe(2)
  })

  it('the owner\'s numbers: activation, first booking, week 4 and the guest steps, without the owner\'s own account', async () => {
    const text = readFileSync(join(__dirname, '../../docs/owner-numbers.sql'), 'utf8')
    expect(text).toContain("('put-your-link-name-here')") // no real name in a public file
    const C = '00000000-0000-0000-0000-00000000000c', D = '00000000-0000-0000-0000-00000000000d', ME = '00000000-0000-0000-0000-00000000000e'
    await db.exec('begin')
    try {
      // C and D joined 8 weeks ago: C was booked on day 3 and on day 24, D only on day 10. ME is the owner, same as C.
      await db.exec(`
        insert into auth.users values ('${C}'), ('${D}'), ('${ME}');
        insert into public.profiles (id, handle, name, created_at) select v.id::uuid, v.handle, 'X', date_trunc('week', now()) - interval '8 weeks' + interval '1 hour'
          from (values ('${C}', 'cara'), ('${D}', null), ('${ME}', 'owner-link')) v(id, handle);
        insert into public.event_types (id, host_id, slug, title, duration_min) select gen_random_uuid(), id, 'intro', 'Intro', 30 from public.profiles where id in ('${C}', '${D}', '${ME}');
        insert into public.google_tokens (host_id, enc_refresh, scopes) values ('${C}', 'x', 'x'), ('${ME}', 'x', 'x');
        insert into public.bookings (host_id, event_type_id, guest_name, guest_email, start_utc, end_utc, status, manage_token_hash, created_at)
          select e.host_id, e.id, 'Guest', 'g@x.io', p.created_at + make_interval(days => v.d + 1), p.created_at + make_interval(days => v.d + 1, mins => 30), 'confirmed', 'h', p.created_at + make_interval(days => v.d)
          from (values ('${C}', 3), ('${C}', 24), ('${D}', 10), ('${ME}', 3), ('${ME}', 24)) v(h, d) join public.event_types e on e.host_id = v.h::uuid join public.profiles p on p.id = e.host_id;
        insert into public.events (name, session, host_id)
          select unnest(v.names), v.s, v.h::uuid from (values
            ('aaaa', '${C}', array['booking_page_opened', 'booking_page_opened', 'time_picked', 'details_started', 'booking_completed']),
            ('bbbb', '${C}', array['booking_page_opened', 'time_picked']), ('cccc', '${D}', array['booking_page_opened']), ('dddd', '${D}', array['booking_page_opened']),
            ('eeee', '${ME}', array['booking_page_opened', 'booking_completed'])) v(s, h, names);
      `)
      const numbers = async (sql: string) => (await db.query<Record<string, unknown>>(sql)).rows.map((r) => Object.fromEntries(Object.entries(r).map(([k, v]) => [k, v === null || k === 'week_starting' ? v : Number(v)])))
      const rows = await numbers(text.replace('put-your-link-name-here', 'owner-link'))
      expect(rows).toHaveLength(12)
      expect(rows[8]).toMatchObject({ new_hosts: 2, of_those_finished_setup: 1, google_connected_now: 1, first_booking_within_7_days: 1, active_in_week_4: 1 })
      expect(rows[0]).toMatchObject({ booking_page_visits: 4, visits_picked_a_time: 2, visits_started_details: 1, visits_booked: 1, opened_to_booked_percent: 25, first_booking_within_7_days: null, active_in_week_4: null })
      expect((await numbers(text))[8]).toMatchObject({ new_hosts: 3, active_in_week_4: 2 }) // with the line left as it is, everyone is counted
    } finally { await db.exec('rollback') }
  })

  it('private notes: only their host reads them, only the server writes them, gone with the booking', async () => {
    const id = (await book(A, '10000000-0000-0000-0000-000000000001', '2028-01-04T04:30:00Z', '2028-01-04T05:00:00Z'), (await db.query<{ id: string }>(`select id from public.bookings where start_utc = '2028-01-04T04:30:00Z'`)).rows[0].id)
    await as('service_role', null, 'insert into public.booking_notes (booking_id, host_id, body) values ($1, $2, $3)', [id, A, 'Bring the report'])
    expect((await as('authenticated', A, 'select body from public.booking_notes')).rows).toEqual([{ body: 'Bring the report' }])
    expect((await as('authenticated', B, 'select body from public.booking_notes')).rows).toEqual([])
    await expect(as('anon', null, 'select * from public.booking_notes')).rejects.toThrow(/permission denied/)
    await expect(as('authenticated', A, `update public.booking_notes set body = 'x'`)).rejects.toThrow(/permission denied/)
    await db.query('delete from public.bookings where id = $1', [id])
    expect((await db.query('select 1 from public.booking_notes')).rows).toHaveLength(0)
  })

  it('API keys: shown once, stored as a hash, only their host sees or removes them, at most 5', async () => {
    const make = async (uid: string | null, name = 'CRM', scope = 'full') => (await as<{ k: string }>('authenticated', uid, 'select public.create_api_key($1, $2) as k', [name, scope])).rows[0].k
    const key = await make(A)
    expect(key).toMatch(/^avk_[0-9a-f]{64}$/)
    const hash = createHash('sha256').update(key).digest('hex')
    expect(JSON.stringify((await db.query('select * from public.api_keys')).rows)).not.toContain(key)
    expect((await as('service_role', null, 'select host_id, scope from public.use_api_key($1)', [hash])).rows).toEqual([{ host_id: A, scope: 'full' }])
    expect((await as('service_role', null, 'select * from public.use_api_key($1)', ['0'.repeat(64)])).rows).toEqual([])
    expect((await as('authenticated', A, 'select name, hint, last_used_at from public.api_keys')).rows).toMatchObject([{ name: 'CRM', hint: key.slice(0, 8) }])
    expect((await as('authenticated', B, 'select name from public.api_keys')).rows).toEqual([])
    await as('authenticated', B, 'delete from public.api_keys')
    expect((await db.query('select 1 from public.api_keys')).rows).toHaveLength(1) // B can't remove A's key
    await expect(as('authenticated', A, 'select key_hash from public.api_keys')).rejects.toThrow(/permission denied/)
    await expect(as('authenticated', A, `insert into public.api_keys (host_id, name, scope, hint, key_hash) values ('${A}', 'x', 'full', 'avk_0000', '${'0'.repeat(64)}')`)).rejects.toThrow(/permission denied/)
    for (const role of ['anon', 'authenticated'] as const) await expect(as(role, A, `select public.use_api_key('${hash}')`)).rejects.toThrow(/permission denied/)
    await expect(as('anon', null, `select public.create_api_key('x', 'full')`)).rejects.toThrow(/permission denied/)
    await expect(make(null)).rejects.toThrow(/not signed in/)
    await expect(make(A, 'x', 'admin')).rejects.toThrow(/check/)
    for (let i = 0; i < 4; i++) await make(A, `k${i}`)
    await expect(make(A, 'sixth')).rejects.toThrow(/limit reached/)
    await as('authenticated', A, 'delete from public.api_keys')
    expect((await as('service_role', null, 'select * from public.use_api_key($1)', [hash])).rows).toEqual([]) // removed keys stop at once
  })

  it('visits: the server saves events, a host sees only their own totals per visit, and old events go', async () => {
    const add = (session: string, events: object[]) => as('service_role', null, 'select public.add_events($1, $2, $3)', [session, 'phone', JSON.stringify(events)])
    const open = (handle: string, src?: string) => ({ name: 'booking_page_opened', props: { host_known: true, ...(src ? { src } : {}) }, handle })
    await db.exec(`insert into public.events (name, session, ts) values ('demo_booked', 'old1', now() - interval '2 years')`)
    await add('aaaa1111', [open('anita', 'whatsapp'), open('anita', 'whatsapp'), { name: 'page_viewed', props: {}, handle: 'anita' }])
    await add('bbbb2222', [open('anita', 'whatsapp'), open('priya'), open('nobody-here')])
    expect((await as('authenticated', A, 'select src, views from public.my_page_views()')).rows).toEqual([{ src: 'whatsapp', views: 2 }])
    expect((await as('authenticated', B, 'select src, views from public.my_page_views()')).rows).toEqual([{ src: '', views: 1 }])
    expect((await db.query(`select 1 from public.events where session = 'old1'`)).rows).toHaveLength(0)
    for (const role of ['anon', 'authenticated'] as const) await expect(as(role, A, `select public.add_events('x', 'phone', '[]')`)).rejects.toThrow(/permission denied/)
    await expect(as('anon', null, 'select * from public.my_page_views()')).rejects.toThrow(/permission denied/)
  })

  it('limits: counts per key, names the limit reached, starts again after the window, clears old counters', async () => {
    const take = async (keys: string[], limits: number[], secs: number[]) =>
      (await as<{ n: number }>('service_role', null, 'select public.take_limits($1, $2, $3) as n', [keys, limits, secs])).rows[0].n
    expect(await take([], [], [])).toBe(0)
    expect([await take(['a', 'b'], [2, 9], [60, 60]), await take(['a', 'b'], [2, 9], [60, 60]), await take(['a', 'b'], [2, 9], [60, 60])]).toEqual([0, 0, 1])
    expect(await take(['c', 'b'], [9, 2], [60, 60])).toBe(2) // b was counted twice; the refused third call stopped at a
    await db.exec(`update public.rate_limits set expires_at = now() - interval '1 second'`)
    expect(await take(['a'], [2], [60])).toBe(0)
    expect((await db.query('select key from public.rate_limits')).rows).toEqual([{ key: 'a' }])
  })

  it('limits: only the server may count, and nobody can read or reset the counters', async () => {
    for (const role of ['anon', 'authenticated'] as const) {
      await expect(as(role, A, `select public.take_limits('{a}', '{1}', '{1}')`)).rejects.toThrow(/permission denied/)
    }
    for (const role of ['anon', 'authenticated', 'service_role'] as const) {
      await expect(as(role, A, 'select * from public.rate_limits')).rejects.toThrow(/permission denied/)
      await expect(as(role, A, 'delete from public.rate_limits')).rejects.toThrow(/permission denied/)
    }
  })

  it('enforces link-name rules', async () => {
    await expect(db.query(`update public.profiles set handle = 'Bad Name' where id = '${A}'`)).rejects.toThrow(/check/)
    await expect(db.query(`update public.profiles set handle = 'priya' where id = '${A}'`)).rejects.toThrow(/unique|duplicate/)
  })

  it('blocks double booking at the database level, but not after a cancellation', async () => {
    const et = '10000000-0000-0000-0000-000000000001'
    await book(A, et, '2027-01-04T04:30:00Z', '2027-01-04T05:00:00Z')
    await expect(book(A, et, '2027-01-04T04:45:00Z', '2027-01-04T05:15:00Z')).rejects.toThrow(/bookings_no_overlap/)
    // Back-to-back is fine; another host at the same time is fine.
    await book(A, et, '2027-01-04T05:00:00Z', '2027-01-04T05:30:00Z')
    await book(B, '10000000-0000-0000-0000-000000000002', '2027-01-04T04:30:00Z', '2027-01-04T05:00:00Z')
    // A cancelled booking frees the time.
    await db.query(`update public.bookings set status = 'cancelled' where host_id = $1 and start_utc = '2027-01-04T04:30:00Z'`, [A])
    await book(A, et, '2027-01-04T04:30:00Z', '2027-01-04T05:00:00Z')
  })

  it('rejects bad booking data', async () => {
    const et = '10000000-0000-0000-0000-000000000001'
    await expect(book(A, et, '2027-02-01T05:00:00Z', '2027-02-01T04:00:00Z')).rejects.toThrow(/check/)
    await expect(db.query(
      `insert into public.bookings (host_id, event_type_id, guest_name, guest_email, start_utc, end_utc, manage_token_hash)
       values ($1, $2, 'R', 'not-an-email', now(), now() + interval '30 min', 'h')`, [A, et],
    )).rejects.toThrow(/check/)
  })

  it('guests (anon) can list no hosts, no meetings and no bookings: the server shows them one page at a time (0015)', async () => {
    await expect(as('anon', null, `select handle from public.public_profiles`)).rejects.toThrow(/does not exist/)
    await expect(as('anon', null, `select * from public.profiles`)).rejects.toThrow(/permission denied/)
    await expect(as('anon', null, `select slug from public.event_types`)).rejects.toThrow(/permission denied/)
    // Guests have no table rights on bookings at all (stronger than RLS returning zero rows).
    await expect(as('anon', null, `select * from public.bookings`)).rejects.toThrow(/permission denied/)
    await expect(as('anon', null, `insert into public.bookings (host_id, event_type_id, guest_name, guest_email, start_utc, end_utc, manage_token_hash)
      values ('${A}', '10000000-0000-0000-0000-000000000001', 'Hacker', 'h@x.io', now(), now() + interval '1 hour', 'h')`)).rejects.toThrow(/permission denied|row-level security/)
  })

  it('hosts see only their own bookings and cannot edit other profiles', async () => {
    const mine = await as<{ host_id: string }>('authenticated', A, `select host_id from public.bookings`)
    expect(mine.rows.length).toBeGreaterThan(0)
    expect(mine.rows.every((r) => r.host_id === A)).toBe(true)
    const r = await as('authenticated', A, `update public.profiles set name = 'Hacked' where id = '${B}'`)
    expect(r.affectedRows).toBe(0)
  })

  it('analytics events: no browser access at all (the track function inserts server-side)', async () => {
    await expect(as('anon', null, `insert into public.events (name, session, width) values ('page_viewed', 'abc12345', 'phone')`)).rejects.toThrow(/permission denied/)
    await expect(as('authenticated', A, `insert into public.events (name, session) values ('page_viewed', 'abc12345')`)).rejects.toThrow(/permission denied/)
    await expect(as('anon', null, `select * from public.events`)).rejects.toThrow(/permission denied/)
  })

  it('a host cannot make themselves admin (critical: privilege escalation)', async () => {
    await expect(as('authenticated', A, `update public.profiles set role = 'admin' where id = '${A}'`)).rejects.toThrow(/permission denied|server/)
    await db.exec(`insert into auth.users values ('00000000-0000-0000-0000-0000000000cc')`)
    await expect(as('authenticated', '00000000-0000-0000-0000-0000000000cc',
      `insert into public.profiles (id, handle, name, role) values ('00000000-0000-0000-0000-0000000000cc', 'sneaky', 'S', 'admin')`)).rejects.toThrow(/permission denied|server/)
    // A normal profile edit still works.
    const ok = await as('authenticated', A, `update public.profiles set headline = 'Maths tutor' where id = '${A}'`)
    expect(ok.affectedRows).toBe(1)
    const role = await db.query<{ role: string }>(`select role from public.profiles where id = '${A}'`)
    expect(role.rows[0].role).toBe('host')
  })

  it('hosts may change only the status of their bookings', async () => {
    await expect(as('authenticated', A, `update public.bookings set guest_email = 'x@y.io' where host_id = '${A}'`)).rejects.toThrow(/permission denied/)
    await expect(as('authenticated', A, `update public.bookings set manage_token_hash = 'x' where host_id = '${A}'`)).rejects.toThrow(/permission denied/)
    const r = await as('authenticated', A, `update public.bookings set status = 'cancelled' where host_id = '${A}' and start_utc = '2027-01-04T05:00:00Z'`)
    expect(r.affectedRows).toBe(1)
  })

  it('a signed-in host sees only their own profile and meetings, and asks about one link name at a time', async () => {
    expect((await as('authenticated', A, `select handle from public.profiles`)).rows).toEqual([{ handle: 'anita' }])
    expect((await as<{ host_id: string }>('authenticated', A, `select host_id from public.event_types`)).rows.every((r) => r.host_id === A)).toBe(true)
    const taken = async (uid: string, name: string) => (await as<{ t: boolean }>('authenticated', uid, 'select public.handle_taken($1) as t', [name])).rows[0].t
    expect([await taken(A, 'priya'), await taken(A, 'PRIYA'), await taken(A, 'anita'), await taken(A, 'nobody-here')]).toEqual([true, true, false, false])
    await expect(as('anon', null, `select public.handle_taken('priya')`)).rejects.toThrow(/permission denied/)
  })

  it('more data rules: reserved names, day-off rows, phone format', async () => {
    await expect(db.query(`update public.profiles set handle = 'admin' where id = '${A}'`)).rejects.toThrow(/check/)
    await expect(db.query(`insert into public.availability_overrides (host_id, day, start_min) values ('${A}', '2027-01-05', 600)`)).rejects.toThrow(/check/)
    await db.query(`insert into public.availability_overrides (host_id, day) values ('${A}', '2027-01-05')`) // whole day off
    await expect(db.query(`insert into public.bookings (host_id, event_type_id, guest_name, guest_email, guest_phone, start_utc, end_utc, manage_token_hash)
      values ('${A}', '10000000-0000-0000-0000-000000000001', 'Rahul', 'r@x.io', '<script>', '2027-03-01T05:00:00Z', '2027-03-01T05:30:00Z', 'h')`)).rejects.toThrow(/check/)
  })

  it('passes the Supabase linter basics: extension schema, fixed search_path, no TRUNCATE for browser roles', async () => {
    const ext = await db.query<{ nspname: string }>(
      `select n.nspname from pg_extension e join pg_namespace n on n.oid = e.extnamespace where e.extname = 'btree_gist'`,
    )
    expect(ext.rows[0]?.nspname).toBe('extensions')
    const fn = await db.query<{ proconfig: string[] | null }>(`select proconfig from pg_proc where proname = 'profiles_role_guard'`)
    expect(fn.rows[0]?.proconfig).toContain('search_path=""')
    const tr = await db.query<{ n: number }>(
      `select count(*)::int as n from pg_class c, unnest(array['anon','authenticated']) r
       where c.relnamespace = 'public'::regnamespace and c.relkind = 'r' and has_table_privilege(r, c.oid, 'TRUNCATE')`,
    )
    expect(tr.rows[0]?.n).toBe(0)
  })

  it('nobody can write to someone else\'s profile: the old public view is gone (0015)', async () => {
    for (const [role, uid] of [['anon', null], ['authenticated', A]] as const) await expect(as(role, uid, `update public.public_profiles set name = 'Hacked' where handle = 'priya'`)).rejects.toThrow(/does not exist/)
    await expect(as('anon', null, `update public.profiles set name = 'Hacked' where handle = 'priya'`)).rejects.toThrow(/permission denied/)
    await as('authenticated', A, `update public.profiles set name = 'Hacked' where handle = 'priya'`) // row-level security: no row matches
    expect((await db.query(`select name from public.profiles where handle = 'priya'`)).rows).toEqual([{ name: 'Priya Sharma' }])
  })

  it('hosts can only cancel: no re-confirming or marking failed', async () => {
    await expect(as('authenticated', A, `update public.bookings set status = 'confirmed' where host_id = '${A}' and status = 'cancelled'`))
      .resolves.toMatchObject({ affectedRows: 0 }) // cancelled rows are out of reach
    await expect(as('authenticated', A, `update public.bookings set status = 'failed' where host_id = '${A}' and status = 'confirmed'`))
      .rejects.toThrow(/row-level security/)
  })

  it('reserved link names match the app (core RESERVED_HANDLES)', async () => {
    const m = SQL.match(/handle not in \(([^)]*)\)/)
    const sqlList = [...(m?.[1] ?? '').matchAll(/'([a-z]+)'/g)].map((x) => x[1]).sort()
    expect(sqlList).toEqual([...RESERVED_HANDLES].sort())
  })

  it('hosts can manage their own hours and meeting types', async () => {
    await as('authenticated', A, `insert into public.availability_weekly (host_id, weekday, start_min, end_min) values ('${A}', 1, 540, 1020)`)
    await as('authenticated', A, `insert into public.event_types (host_id, slug, title, duration_min) values ('${A}', 'deep-dive', 'Deep dive', 60)`)
    const h = await as<{ n: number }>('authenticated', A, `select count(*)::int as n from public.availability_weekly`)
    expect(h.rows[0]?.n).toBe(1)
    await expect(as('authenticated', B, `insert into public.availability_weekly (host_id, weekday, start_min, end_min) values ('${A}', 2, 540, 600)`))
      .rejects.toThrow(/row-level security/)
    const g = await as<{ slug: string }>('authenticated', A, `select slug from public.event_types order by slug`)
    expect(g.rows.map((r) => r.slug)).toEqual(['deep-dive', 'intro'])
  })

  it('host actions run as one transaction, only for the signed-in host', async () => {
    const C = '00000000-0000-0000-0000-0000000000ce'
    await db.exec(`insert into auth.users values ('${C}'); insert into public.profiles (id) values ('${C}')`)
    const week = JSON.stringify([{ weekday: 1, start_min: 540, end_min: 1020 }, { weekday: 2, start_min: 540, end_min: 1020 }])
    const setup = (handle: string) =>
      as('authenticated', C, `select public.complete_setup($1, 'Chitra Iyer', 'Asia/Kolkata', $2::jsonb, 'intro', 'Intro call', 30, 'Google Meet')`, [handle, week])

    // All or nothing: a taken link name rolls back the hours too.
    await expect(setup('priya')).rejects.toThrow(/duplicate key|unique/)
    const none = await db.query<{ n: number }>(`select count(*)::int as n from public.availability_weekly where host_id = '${C}'`)
    expect(none.rows[0]?.n).toBe(0)

    await setup('chitra')
    const p = await db.query<{ handle: string; n: number; e: number }>(`select handle,
      (select count(*)::int from public.availability_weekly where host_id = '${C}') as n,
      (select count(*)::int from public.event_types where host_id = '${C}') as e from public.profiles where id = '${C}'`)
    expect(p.rows[0]).toEqual({ handle: 'chitra', n: 2, e: 1 })

    // Replace hours and days off; other hosts are untouched; empty hours are refused.
    const before = await db.query<{ n: number }>(`select count(*)::int as n from public.availability_weekly where host_id <> '${C}'`)
    await as('authenticated', C, `select public.save_hours($1::jsonb)`, [JSON.stringify([{ weekday: 3, start_min: 600, end_min: 660 }])])
    await as('authenticated', C, `select public.set_days_off($1::date[])`, [['2027-02-01', '2027-02-01', '2027-02-02']])
    const after = await db.query<{ mine: number; others: number; off: number }>(`select
      (select count(*)::int from public.availability_weekly where host_id = '${C}') as mine,
      (select count(*)::int from public.availability_weekly where host_id <> '${C}') as others,
      (select count(*)::int from public.availability_overrides where host_id = '${C}') as off`)
    expect(after.rows[0]).toEqual({ mine: 1, others: before.rows[0]?.n, off: 2 })
    await expect(as('authenticated', C, `select public.save_hours('[]'::jsonb)`)).rejects.toThrow(/1 to 50/)

    // Guests can't call them at all.
    await expect(as('anon', null, `select public.save_hours($1::jsonb)`, [week])).rejects.toThrow(/permission denied/)
    await expect(as('anon', null, `select public.set_days_off('{}'::date[])`)).rejects.toThrow(/permission denied/)
  })

  it('abuse limits: a signed-in host cannot fill the database with rows', async () => {
    const D = '00000000-0000-0000-0000-0000000000d1'
    await db.exec(`insert into auth.users values ('${D}'); insert into public.profiles (id) values ('${D}')`)
    const fifty = JSON.stringify(Array.from({ length: 50 }, (_, i) => ({ weekday: i % 7, start_min: i, end_min: i + 1 })))
    await as('authenticated', D, `select public.save_hours($1::jsonb)`, [fifty]) // exactly at the cap: fine
    await expect(as('authenticated', D, `insert into public.availability_weekly (host_id, weekday, start_min, end_min) values ('${D}', 1, 900, 960)`))
      .rejects.toThrow(/limit reached/)
    for (let i = 0; i < 50; i++) await as('authenticated', D, `insert into public.event_types (host_id, slug, title, duration_min) values ('${D}', 'm${i}', 'M', 30)`)
    await expect(as('authenticated', D, `insert into public.event_types (host_id, slug, title, duration_min) values ('${D}', 'm50', 'M', 30)`))
      .rejects.toThrow(/limit reached/)
    // The server (service role / migrations) is not capped.
    await db.query(`insert into public.event_types (host_id, slug, title, duration_min) values ('${D}', 'server', 'S', 30)`)
  })

  it('hosts cannot read the hash of a guest manage link', async () => {
    await expect(as('authenticated', A, `select manage_token_hash from public.bookings`)).rejects.toThrow(/permission denied/)
    await expect(as('authenticated', A, `select * from public.bookings`)).rejects.toThrow(/permission denied/)
    const ok = await as<{ id: string }>('authenticated', A, `select id, guest_name, start_utc, status from public.bookings`)
    expect(ok.rows.length).toBeGreaterThan(0)
  })

  it('tables, sequences and functions added later get no browser rights automatically', async () => {
    await db.exec(`create table public.later_table (id int); create function public.later_fn() returns int language sql as 'select 1';`)
    const r = await db.query<{ t: boolean; f: boolean }>(`select
      has_table_privilege('anon', 'public.later_table', 'SELECT') or has_table_privilege('authenticated', 'public.later_table', 'INSERT') as t,
      has_function_privilege('anon', 'public.later_fn()', 'EXECUTE') as f`)
    expect(r.rows[0]).toEqual({ t: false, f: false })
    await db.exec(`drop table public.later_table; drop function public.later_fn();`)
  })

  it('the server role can read a host and book, move and cancel, but nothing more', async () => {
    const S = (sql: string, p: unknown[] = []) => as('service_role', null, sql, p)
    const host = await S(`select p.id, (select count(*)::int from public.availability_weekly w where w.host_id = p.id) as hours
      from public.profiles p where p.handle = 'priya'`)
    expect(host.rows).toHaveLength(1)
    await S(`insert into public.bookings (host_id, event_type_id, guest_name, guest_email, start_utc, end_utc, manage_token_hash)
      values ('${B}', '10000000-0000-0000-0000-000000000002', 'Server Guest', 'g@x.io', '2027-05-03T05:00:00Z', '2027-05-03T05:30:00Z', 'h')`)
    const moved = await S(`update public.bookings set start_utc = '2027-05-03T06:00:00Z', end_utc = '2027-05-03T06:30:00Z', status = 'cancelled'
      where guest_name = 'Server Guest'`)
    expect(moved.affectedRows).toBe(1)
    // Not allowed: changing who the booking belongs to, deleting, or touching host settings.
    await expect(S(`update public.bookings set host_id = '${A}' where guest_name = 'Server Guest'`)).rejects.toThrow(/permission denied/)
    await expect(S(`delete from public.bookings where guest_name = 'Server Guest'`)).rejects.toThrow(/permission denied/)
    await expect(S(`update public.profiles set name = 'x' where handle = 'priya'`)).rejects.toThrow(/permission denied/)
  })

  it('calendar keys: only the server can read them; a host sees just their own connection status', async () => {
    await db.query(`insert into public.google_tokens (host_id, enc_refresh, scopes, google_email) values ($1, 'ENCRYPTED', 'calendar.freebusy', 'anita@gmail.com')`, [A])
    // Guests and hosts can't read the table at all, not even their own row.
    await expect(as('anon', null, `select * from public.google_tokens`)).rejects.toThrow(/permission denied/)
    await expect(as('authenticated', A, `select enc_refresh from public.google_tokens`)).rejects.toThrow(/permission denied/)
    await expect(as('authenticated', A, `insert into public.google_tokens (host_id, enc_refresh, scopes) values ('${A}', 'x', 'y')`)).rejects.toThrow(/permission denied/)
    // Status only, and only their own.
    const mine = await as<{ connected: boolean; google_email: string }>('authenticated', A, `select * from public.my_calendar_status()`)
    expect(mine.rows).toEqual([expect.objectContaining({ connected: true, status: 'ok', google_email: 'anita@gmail.com' })])
    const other = await as<{ connected: boolean }>('authenticated', B, `select * from public.my_calendar_status()`)
    expect(other.rows).toEqual([expect.objectContaining({ connected: false })])
    await expect(as('anon', null, `select * from public.my_calendar_status()`)).rejects.toThrow(/permission denied/)
    // The server reads it; a host can disconnect only themselves.
    const srv = await as<{ enc_refresh: string }>('service_role', null, `select enc_refresh from public.google_tokens where host_id = $1`, [A])
    expect(srv.rows[0]?.enc_refresh).toBe('ENCRYPTED')
    await as('authenticated', B, `select public.disconnect_my_calendar()`)
    expect((await db.query(`select count(*)::int as n from public.google_tokens`)).rows[0]).toEqual({ n: 1 })
    await as('authenticated', A, `select public.disconnect_my_calendar()`)
    expect((await db.query(`select count(*)::int as n from public.google_tokens`)).rows[0]).toEqual({ n: 0 })
  })

  it('0014: booking emails removed (no Gmail keys kept); each host sets only their own reminders', async () => {
    expect((await db.query(`select to_regclass('public.google_mail') as t`)).rows[0]).toEqual({ t: null })
    await expect(as('authenticated', A, `select * from public.my_mail_status()`)).rejects.toThrow(/does not exist/)
    // Defaults: an email an hour before, no extra pop-up.
    const mine = await as<Record<string, unknown>>('authenticated', A, `select remind_email_min, remind_popup_min from public.profiles where id = '${A}'`)
    expect(mine.rows[0]).toEqual({ remind_email_min: 60, remind_popup_min: null })
    await as('authenticated', A, `update public.profiles set remind_email_min = 1440, remind_popup_min = 10 where id = '${A}'`)
    expect((await db.query(`select remind_email_min, remind_popup_min from public.profiles where id = $1`, [A])).rows[0]).toEqual({ remind_email_min: 1440, remind_popup_min: 10 })
    await as('authenticated', A, `update public.profiles set remind_email_min = null where id = '${A}'`) // off
    await expect(as('authenticated', A, `update public.profiles set remind_email_min = 7 where id = '${A}'`)).rejects.toThrow(/check/)
    // Someone else's row: row-level security hides it, so nothing changes.
    const other = await as('authenticated', B, `update public.profiles set remind_email_min = 15 where id = '${A}'`)
    expect(other.affectedRows).toBe(0)
    // The calendar mode stays the server's.
    await expect(as('authenticated', A, `update public.profiles set calendar_mode = 'primary' where id = '${A}'`)).rejects.toThrow(/permission denied/)
    await db.query(`update public.profiles set remind_email_min = 60, remind_popup_min = null where id = $1`, [A])
  })

  it('Meet links: the server sets them, hosts read them, nobody else changes them', async () => {
    await expect(as('authenticated', A, `update public.bookings set meet_url = 'https://meet.google.com/abc-defg-hij' where host_id = '${A}'`)).rejects.toThrow(/permission denied/)
    const r = await as('service_role', null, `update public.bookings set meet_url = 'https://meet.google.com/abc-defg-hij', google_event_id = 'evt1' where host_id = $1`, [A])
    expect(r.affectedRows).toBeGreaterThan(0)
    await expect(as('service_role', null, `update public.bookings set meet_url = 'https://evil.example.com' where host_id = $1`, [A])).rejects.toThrow(/check/)
    const seen = await as<{ meet_url: string }>('authenticated', A, `select meet_url from public.bookings where meet_url is not null limit 1`)
    expect(seen.rows[0]?.meet_url).toBe('https://meet.google.com/abc-defg-hij')
  })

  it('Google status: which features are on (calendar by scopes, sheet by id), only for the host themself', async () => {
    await db.query(`insert into public.google_tokens (host_id, enc_refresh, scopes, google_email, sheet_id) values ($1, 'ENC', $2, 'a@gmail.com', $3)`,
      [A, 'openid https://www.googleapis.com/auth/calendar.freebusy https://www.googleapis.com/auth/calendar.app.created https://www.googleapis.com/auth/drive.file', '1AbCdEfGhIjKlMnOpQrStUvWxYz0123456789'])
    const mine = await as<Record<string, unknown>>('authenticated', A, `select * from public.my_google_status()`)
    expect(mine.rows[0]).toMatchObject({ connected: true, calendar: true, sheet_id: '1AbCdEfGhIjKlMnOpQrStUvWxYz0123456789' })
    const other = await as<Record<string, unknown>>('authenticated', B, `select * from public.my_google_status()`)
    expect(other.rows[0]).toMatchObject({ connected: false, calendar: false, sheet_id: null })
    await expect(as('anon', null, `select * from public.my_google_status()`)).rejects.toThrow(/permission denied/)
    await expect(db.query(`update public.google_tokens set sheet_id = 'bad id!' where host_id = $1`, [A])).rejects.toThrow(/check/)
    await db.query(`delete from public.google_tokens`)
  })

  it('Avasara calendar: per-host mode (owner sets it, host cannot), its calendar id, and which calendar each event is in', async () => {
    // Default since 0014: the Avasara calendar; the status shows the mode even before Google is connected.
    expect((await as<Record<string, unknown>>('authenticated', A, `select * from public.my_google_status()`)).rows[0]).toMatchObject({ connected: false, calendar_mode: 'avasara' })
    await db.query(`update public.profiles set calendar_mode = 'primary' where id = $1`, [A])
    // A host can't switch themselves (column not in their update grant); the owner can, in the SQL editor.
    await expect(as('authenticated', A, `update public.profiles set calendar_mode = 'avasara' where id = '${A}'`)).rejects.toThrow(/permission denied/)
    await db.query(`update public.profiles set calendar_mode = 'avasara' where id = $1`, [A])
    await expect(db.query(`update public.profiles set calendar_mode = 'other' where id = $1`, [A])).rejects.toThrow(/check/)
    // Connected with the non-sensitive permission: calendar counts as on.
    await db.query(`insert into public.google_tokens (host_id, enc_refresh, scopes, google_email) values ($1, 'ENC', $2, 'a@gmail.com')`,
      [A, 'https://www.googleapis.com/auth/calendar.freebusy https://www.googleapis.com/auth/calendar.app.created'])
    expect((await as<Record<string, unknown>>('authenticated', A, `select * from public.my_google_status()`)).rows[0]).toMatchObject({ connected: true, calendar: true, calendar_mode: 'avasara' })
    // Connected the old way (events.owned) while in Avasara mode: calendar counts as off, so Home asks to reconnect.
    await db.query(`update public.google_tokens set scopes = $2 where host_id = $1`, [A, 'https://www.googleapis.com/auth/calendar.freebusy https://www.googleapis.com/auth/calendar.events.owned'])
    expect((await as<Record<string, unknown>>('authenticated', A, `select * from public.my_google_status()`)).rows[0]).toMatchObject({ connected: true, calendar: false })
    // The calendar's id: set by the server (it survives a disconnect), never by the host.
    const set = await as('service_role', null, `update public.profiles set avasara_calendar_id = 'abc123def456@group.calendar.google.com' where id = $1`, [A])
    expect(set.affectedRows).toBe(1)
    await expect(as('authenticated', A, `update public.profiles set avasara_calendar_id = 'x1234@group.calendar.google.com' where id = '${A}'`)).rejects.toThrow(/permission denied/)
    await expect(db.query(`update public.profiles set avasara_calendar_id = 'bad id!' where id = $1`, [A])).rejects.toThrow(/check/)
    // The server records which calendar a booking's event is in; nobody else can.
    const r = await as('service_role', null, `update public.bookings set google_calendar_id = 'abc123def456@group.calendar.google.com' where host_id = $1`, [A])
    expect(r.affectedRows).toBeGreaterThan(0)
    await expect(as('authenticated', A, `update public.bookings set google_calendar_id = 'x1234@group.calendar.google.com' where host_id = '${A}'`)).rejects.toThrow(/permission denied/)
    await db.query(`delete from public.google_tokens`)
    await db.query(`update public.profiles set calendar_mode = 'avasara', avasara_calendar_id = null where id = $1`, [A])
  })

  it('busy calendars: the server saves up to 10, the host sees only how many, another Google account clears them', async () => {
    const status = async () => (await as<Record<string, unknown>>('authenticated', A, 'select * from public.my_google_status()')).rows[0]
    expect(await status()).toMatchObject({ connected: false, busy_calendars: 0 })
    await as('service_role', null, `insert into public.google_tokens (host_id, enc_refresh, scopes, google_email) values ($1, 'ENC', 'calendar.freebusy calendar.app.created', 'a@gmail.com')`, [A])
    const save = (ids: string[]) => as('service_role', null, 'update public.google_tokens set busy_calendars = $2 where host_id = $1', [A, ids])
    await save(['family@group.calendar.google.com', 'mum@gmail.com'])
    expect(await status()).toMatchObject({ connected: true, calendar: true, busy_calendars: 2 })
    expect(JSON.stringify(await status())).not.toContain('mum@gmail.com')
    await expect(as('authenticated', A, 'select busy_calendars from public.google_tokens')).rejects.toThrow(/permission denied/)
    await expect(save(Array.from({ length: 11 }, (_, i) => `c${i}@x.io`))).rejects.toThrow(/check/)
    const reconnect = (email: string) => as('service_role', null, `insert into public.google_tokens (host_id, enc_refresh, scopes, google_email) values ($1, 'ENC2', 'calendar.freebusy calendar.app.created', $2)
      on conflict (host_id) do update set enc_refresh = excluded.enc_refresh, google_email = excluded.google_email`, [A, email])
    await reconnect('A@gmail.com')
    expect(await status()).toMatchObject({ busy_calendars: 2 }) // the same account
    await db.exec(SQL17) // run twice: nothing is lost
    expect(await status()).toMatchObject({ busy_calendars: 2 })
    await reconnect('other@gmail.com')
    expect(await status()).toMatchObject({ busy_calendars: 0 })
    await db.query('delete from public.google_tokens')
  })

  it('0015 to 0017 can be run twice, and 0015 never turns the version back', async () => {
    const version = async () => (await as<{ v: number }>('authenticated', A, 'select public.schema_version() as v')).rows[0].v
    await db.exec(SQL16)
    await db.exec(SQL17)
    expect(await version()).toBe(17)
    await db.exec(SQL15)
    expect(await version()).toBe(17)
    expect((await as('service_role', null, 'select public.schema_version() as v')).rows).toEqual([{ v: 17 }])
    await expect(as('anon', null, 'select public.schema_version()')).rejects.toThrow(/permission denied/)
    await db.exec('begin; drop function public.schema_version()')
    await db.exec(SQL15)
    expect(await version()).toBe(15) // 0015 on its own
    await db.exec('rollback')
  })

  it('0016: how late guests may change and the questions, per meeting: set by its host, with limits', async () => {
    const mine = '10000000-0000-0000-0000-000000000001'
    const set = (column: string, value: unknown, uid = A) => as('authenticated', uid, `update public.event_types set ${column} = $1 where id = '${mine}'`, [value])
    expect((await db.query(`select change_notice_min, questions, guest_google from public.event_types where id = '${mine}'`)).rows).toEqual([{ change_notice_min: 1440, questions: [], guest_google: false }])
    await set('change_notice_min', 60)
    await expect(set('change_notice_min', 90)).rejects.toThrow(/check/)
    expect((await set('change_notice_min', 0, B)).affectedRows).toBe(0) // another host's meeting
    const q = (id: string, label = 'Which class?') => ({ id, type: 'short', label, required: true })
    await set('questions', JSON.stringify(['a1b2', 'b1b2', 'c1b2', 'd1b2', 'e1b2'].map((id) => q(id, 'x'.repeat(120)))))
    await expect(set('questions', JSON.stringify(['a', 'b', 'c', 'd', 'e', 'f'].map((id) => q(id))))).rejects.toThrow(/check/)
    await expect(set('questions', JSON.stringify([q('a1b2', 'x'.repeat(6000))]))).rejects.toThrow(/check/)
    await expect(set('questions', '{"a":1}')).rejects.toThrow(/check/)
    await expect(as('anon', null, 'select questions from public.event_types')).rejects.toThrow(/permission denied/)
    await set('questions', '[]')
    await set('change_notice_min', 1440)
  })

  it('0016: older bookings keep the old rule; only the server writes answers, the rule and the late cancel', async () => {
    const S = (sql: string, p: unknown[] = []) => as('service_role', null, sql, p)
    await S(`insert into public.bookings (host_id, event_type_id, guest_name, guest_email, start_utc, end_utc, manage_token_hash)
      values ('${B}', '10000000-0000-0000-0000-000000000002', 'Old Style', 'g@x.io', '2027-06-01T05:00:00Z', '2027-06-01T05:30:00Z', 'h')`)
    expect((await S(`select change_notice_min, answers, guest_verified, late_cancel, coming_start, attended from public.bookings where guest_name = 'Old Style'`)).rows)
      .toEqual([{ change_notice_min: null, answers: null, guest_verified: false, late_cancel: false, coming_start: null, attended: null }])
    const insert = (answers: string) => S(`insert into public.bookings (host_id, event_type_id, guest_name, guest_email, start_utc, end_utc, manage_token_hash, change_notice_min, answers)
      values ('${B}', '10000000-0000-0000-0000-000000000002', 'New Style', 'g@x.io', '2027-06-02T05:00:00Z', '2027-06-02T05:30:00Z', 'h', 1440, $1)`, [answers])
    const five = (a: string) => JSON.stringify([1, 2, 3, 4, 5].map((n) => ({ q: `${n}${'q'.repeat(119)}`, a })))
    await expect(insert(five('a'.repeat(4000)))).rejects.toThrow(/check/)
    await expect(insert('{"q":"x","a":"y"}')).rejects.toThrow(/check/)
    await insert(five('"'.repeat(1000))) // the longest answers the app allows, and every letter needs escaping
    expect((await as('authenticated', B, `select jsonb_array_length(answers) as n from public.bookings where guest_name = 'New Style'`)).rows).toEqual([{ n: 5 }])
    for (const change of ['answers = null', 'change_notice_min = 0', 'late_cancel = true', 'attended = true', 'coming_start = now()']) {
      await expect(as('authenticated', B, `update public.bookings set ${change} where guest_name = 'New Style'`), change).rejects.toThrow(/permission denied/)
    }
    await expect(S(`update public.bookings set answers = null where guest_name = 'New Style'`)).rejects.toThrow(/permission denied/) // answers never change
    expect((await S(`update public.bookings set status = 'cancelled', late_cancel = true, change_notice_min = null, attended = null where guest_name = 'New Style'`)).affectedRows).toBe(1)
  })

  it('0016: a host marks who came, only on their own booking, only once it has started and while it stands', async () => {
    const add = async (host: string, et: string, from: string, status = 'confirmed') => (await db.query<{ id: string }>(
      `insert into public.bookings (host_id, event_type_id, guest_name, guest_email, start_utc, end_utc, status, manage_token_hash)
       values ($1, $2, 'Mark', 'm@x.io', now() + $3::interval, now() + $3::interval + interval '30 minutes', $4, 'h') returning id`, [host, et, from, status])).rows[0].id
    const mark = (uid: string, id: string, came: boolean | null) => as('authenticated', uid, 'select public.mark_attended($1, $2)', [id, came])
    const marked = async (id: string) => (await db.query<{ attended: boolean | null }>('select attended from public.bookings where id = $1', [id])).rows[0].attended
    const et = '10000000-0000-0000-0000-000000000002'
    const running = await add(B, et, '-10 minutes')
    await mark(B, running, true); expect(await marked(running)).toBe(true)
    await mark(B, running, false); expect(await marked(running)).toBe(false)
    await mark(B, running, null); expect(await marked(running)).toBeNull()
    await expect(mark(A, running, true)).rejects.toMatchObject({ code: 'P0002' })
    await expect(as('anon', null, 'select public.mark_attended($1, true)', [running])).rejects.toThrow(/permission denied/)
    await expect(mark(B, await add(B, et, '2 days'), true)).rejects.toMatchObject({ code: 'P0002' })
    await expect(mark(B, await add(B, et, '-2 days', 'cancelled'), true)).rejects.toMatchObject({ code: 'P0002' })
  })

  it('a link name someone gave up stays theirs for 12 months, also after the account is deleted', async () => {
    const C = '00000000-0000-0000-0000-0000000000f1', D = '00000000-0000-0000-0000-0000000000f2', E = '00000000-0000-0000-0000-0000000000f3'
    await db.exec(`insert into auth.users values ('${C}'), ('${D}'), ('${E}'); insert into public.profiles (id, handle, name) values ('${C}', 'cara', 'Cara'), ('${D}', 'dev', 'Dev')`)
    const rename = (uid: string, name: string) => as('authenticated', uid, 'update public.profiles set handle = $1 where id = $2', [name, uid])
    const taken = async (uid: string, name: string) => (await as<{ t: boolean }>('authenticated', uid, 'select public.handle_taken($1) as t', [name])).rows[0].t
    const kept = async (where: string) => (await db.query<{ handle: string }>(`select handle from public.retired_handles where ${where} order by handle`)).rows.map((r) => r.handle)

    await rename(C, 'cara-new')
    await expect(rename(D, 'cara')).rejects.toMatchObject({ code: '23505' }) // the app says "That link name is taken"
    await expect(as('authenticated', E, `insert into public.profiles (id, handle, name) values ('${E}', 'cara', 'E')`)).rejects.toMatchObject({ code: '23505' })
    expect([await taken(D, 'cara'), await taken(C, 'cara')]).toEqual([true, false])
    await as('authenticated', C, 'update public.profiles set handle = null where id = $1', [C]) // given up, no new one: kept too
    expect([await taken(D, 'cara-new'), await taken(C, 'cara-new')]).toEqual([true, false])
    await rename(C, 'cara') // its owner takes it back
    expect(await kept(`host_id = '${C}'`)).toEqual(['cara-new'])

    for (let i = 0; i < 8; i++) await rename(C, `cara-${i}`) // nobody can hoard names: only the newest 5 are kept
    expect(await kept(`host_id = '${C}'`)).toEqual(['cara-2', 'cara-3', 'cara-4', 'cara-5', 'cara-6'])
    await rename(D, 'cara-1') // not among the newest 5, so free again

    await db.exec(`delete from auth.users where id = '${C}'`)
    expect(await kept('host_id is null')).toEqual(['cara-2', 'cara-3', 'cara-4', 'cara-5', 'cara-6', 'cara-7'])
    await expect(rename(D, 'cara-7')).rejects.toMatchObject({ code: '23505' })
    await db.exec(`update public.retired_handles set until = now() - interval '1 second' where handle = 'cara-7'`)
    expect(await taken(D, 'cara-7')).toBe(false)
    await rename(D, 'cara-7') // after 12 months anyone may have it
    for (const role of ['anon', 'authenticated', 'service_role'] as const) await expect(as(role, D, 'select * from public.retired_handles')).rejects.toThrow(/permission denied/)
  })

  it('deleting a sign-in deletes everything of that host at once, also with past bookings, and nothing of others', async () => {
    const C = '00000000-0000-0000-0000-0000000000f5', et = '10000000-0000-0000-0000-0000000000f5', bk = '20000000-0000-0000-0000-0000000000f5'
    await db.exec(`
      insert into auth.users values ('${C}');
      insert into public.profiles (id, handle, name) values ('${C}', 'gone-soon', 'Cara');
      insert into public.event_types (id, host_id, slug, title, duration_min) values ('${et}', '${C}', 'intro', 'Intro', 30);
      insert into public.availability_weekly (host_id, weekday, start_min, end_min) values ('${C}', 1, 540, 600);
      insert into public.availability_overrides (host_id, day) values ('${C}', '2028-01-01');
      insert into public.bookings (id, host_id, event_type_id, guest_name, guest_email, start_utc, end_utc, manage_token_hash) values ('${bk}', '${C}', '${et}', 'Asha', 'asha@example.com', '2026-03-01T05:00Z', '2026-03-01T05:30Z', 'h');
      insert into public.booking_notes (booking_id, host_id, body) values ('${bk}', '${C}', 'note');
      insert into public.meeting_details (event_type_id, host_id, invite_note) values ('${et}', '${C}', 'Hi');
      insert into public.google_tokens (host_id, enc_refresh, scopes) values ('${C}', 'x', 'calendar');
      insert into public.api_keys (host_id, name, scope, hint, key_hash) values ('${C}', 'CRM', 'read', 'avk_1234', repeat('a', 64));
      insert into public.events (name, session, host_id) values ('page_viewed', 'deleted1', '${C}');`)
    const tables = ['event_types', 'availability_weekly', 'availability_overrides', 'bookings', 'booking_notes', 'meeting_details', 'google_tokens', 'api_keys', 'events', 'push_devices', 'retired_handles']
    const left = async (who: string) => Object.fromEntries(await Promise.all(tables.map(async (t) => [t, (await db.query(`select 1 from public.${t} where host_id = '${who}'`)).rows.length])))
    const others = await left(A)
    // Supabase's sign-in service owns nothing in "public"; it only deletes the user.
    await db.exec(`create role auth_service nologin; grant usage on schema auth to auth_service; grant select, delete on auth.users to auth_service; set role auth_service; delete from auth.users where id = '${C}'; reset role; drop owned by auth_service; drop role auth_service`)
    expect(Object.values(await left(C)).every((n) => n === 0)).toBe(true)
    expect(await left(A)).toEqual(others)
    expect((await db.query(`select 1 from public.events where session = 'deleted1'`)).rows).toHaveLength(1) // a count without a person
    expect((await db.query<{ host_id: string | null }>(`select host_id from public.retired_handles where handle = 'gone-soon'`)).rows).toEqual([{ host_id: null }])
    // A tab still open can't bring the account back.
    await expect(as('authenticated', C, `insert into public.profiles (id, name) values ('${C}', 'Cara')`)).rejects.toMatchObject({ code: '23503' })
  })

  it('counted visits stop at 20,000 a day and while their table is too big, so they never fill the database', async () => {
    const add = () => as('service_role', null, `select public.add_events('capped01', 'phone', '[{"name":"page_viewed"}]')`)
    const saved = async () => (await db.query(`select 1 from public.events where session = 'capped01'`)).rows.length
    await db.exec(`delete from public.rate_limits where key = 'events:day'`)
    await add()
    await db.exec(`update public.rate_limits set hits = 19999 where key = 'events:day'`)
    for (let i = 0; i < 3; i++) await add()
    expect(await saved()).toBe(2)
    await db.exec(`update public.rate_limits set expires_at = now() - interval '1 second' where key = 'events:day'`) // the next day
    await add()
    expect(await saved()).toBe(3)

    const small = SQL15.replace('200 * 1024 * 1024', '1024 * 1024') // the same file with the limit at 1 MB
    expect(small).not.toBe(SQL15)
    await db.exec('begin')
    await db.exec(small)
    await db.exec(`insert into public.events (name, session) select 'page_viewed', 'filler' from generate_series(1, 10000)`)
    await add()
    expect(await saved()).toBe(3)
    await db.exec('rollback')
  })

  it("I'm attending: only the server finds bookings by a guest's email, capital letters don't matter", async () => {
    await db.query(`insert into public.bookings (host_id, event_type_id, guest_name, guest_email, start_utc, end_utc, manage_token_hash) values ($1, '10000000-0000-0000-0000-000000000001', 'Asha', 'Asha_K@Example.com', '2028-03-01T05:00:00Z', '2028-03-01T05:30:00Z', 'h')`, [A])
    const find = async (email: string) => (await as<{ guest_name: string }>('service_role', null, 'select guest_name from public.bookings_of_guest($1)', [email])).rows
    expect(await find('asha_k@EXAMPLE.com')).toEqual([{ guest_name: 'Asha' }])
    for (const other of ['ashaxk@example.com', '%@example.com', '*']) expect(await find(other), other).toEqual([]) // no wildcards
    for (const role of ['anon', 'authenticated'] as const) await expect(as(role, A, `select * from public.bookings_of_guest('asha_k@example.com')`)).rejects.toThrow(/permission denied/)
  })

  it('the address of an in-person meeting: its host writes it, the server reads it, nobody else; at most 200 characters', async () => {
    const mine = '10000000-0000-0000-0000-000000000001'
    await as('authenticated', A, 'update public.meeting_details set address = $1 where event_type_id = $2', ['12 MG Road, Pune', mine])
    expect((await as('service_role', null, 'select address from public.meeting_details')).rows).toEqual([{ address: '12 MG Road, Pune' }])
    expect((await as('authenticated', B, 'select address from public.meeting_details')).rows).toEqual([])
    await expect(as('anon', null, 'select address from public.meeting_details')).rejects.toThrow(/permission denied/)
    await expect(as('authenticated', A, 'update public.meeting_details set address = $1', ['x'.repeat(201)])).rejects.toThrow(/check/)
  })

  it('alert devices: only the server reads or writes them, one row per address, https only, gone with the host', async () => {
    const C = '00000000-0000-0000-0000-0000000000f4'
    await db.exec(`insert into auth.users values ('${C}'); insert into public.profiles (id) values ('${C}')`)
    const save = (host: string, endpoint = 'https://fcm.googleapis.com/x') => as<{ host_id: string }>('service_role', null, `insert into public.push_devices (host_id, endpoint, p256dh, auth) values ($1, $2, repeat('a', 87), repeat('b', 22))
      on conflict (endpoint) do update set host_id = excluded.host_id, p256dh = excluded.p256dh, auth = excluded.auth, created_at = now() returning host_id`, [host, endpoint])
    await save(A)
    expect((await save(C)).rows).toEqual([{ host_id: C }]) // the next person who signs in on that phone
    expect((await db.query('select 1 from public.push_devices')).rows).toHaveLength(1)
    await expect(save(A, 'http://fcm.googleapis.com/x')).rejects.toThrow(/check/)
    for (const role of ['anon', 'authenticated'] as const) await expect(as(role, A, 'select * from public.push_devices')).rejects.toThrow(/permission denied/)
    await db.exec(`delete from auth.users where id = '${C}'`)
    expect((await db.query('select 1 from public.push_devices')).rows).toHaveLength(0)
  })
})

it('0016 without 0015 stops and changes nothing', async () => {
  const old = new PGlite({ extensions: { btree_gist } })
  await old.exec(SUPABASE_STUB)
  await old.exec(SQL.slice(0, SQL.indexOf(SQL15)))
  await expect(old.exec(SQL16)).rejects.toThrow('Run 0015 first, then this file again.')
  expect((await old.query(`select 1 from information_schema.columns where column_name in ('questions', 'attended')`)).rows).toEqual([])
  await old.close()
}, 60_000)
