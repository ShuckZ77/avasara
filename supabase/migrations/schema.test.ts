// @vitest-environment node
// Runs the real migration SQL in PGlite (Postgres compiled to WebAssembly) and checks the rules
// Supabase will enforce. Developer-only: PGlite is never shipped to users.
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { PGlite } from '@electric-sql/pglite'
import { btree_gist } from '@electric-sql/pglite/contrib/btree_gist'
import { beforeAll, describe, expect, it } from 'vitest'

const SQL = readFileSync(join(__dirname, '0001_init.sql'), 'utf8')
const A = '00000000-0000-0000-0000-00000000000a'
const B = '00000000-0000-0000-0000-00000000000b'
let db: PGlite

/** Minimal stand-ins for what Supabase provides: auth.users, auth.uid(), and the anon/authenticated roles. */
const SUPABASE_STUB = `
  create schema auth;
  create table auth.users (id uuid primary key);
  create function auth.uid() returns uuid language sql stable as
    $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
  create role anon nologin;
  create role authenticated nologin;
`
const GRANTS = `
  grant usage on schema public, auth to anon, authenticated;
  grant execute on function auth.uid() to anon, authenticated;
  grant select, insert, update, delete on all tables in schema public to anon, authenticated;
  grant usage on all sequences in schema public to anon, authenticated;
`
/** Run SQL as a Supabase role (anon = guest, authenticated = signed-in host), then back to the superuser. */
async function as<T>(role: 'anon' | 'authenticated', uid: string | null, sql: string, params: unknown[] = []) {
  await db.exec(`set role ${role}; select set_config('request.jwt.claim.sub', '${uid ?? ''}', false);`)
  try {
    return await db.query<T>(sql, params)
  } finally {
    await db.exec('reset role;')
  }
}

beforeAll(async () => {
  db = new PGlite({ extensions: { btree_gist } })
  await db.exec(SUPABASE_STUB)
  await db.exec(SQL)
  await db.exec(GRANTS)
  await db.exec(`
    insert into auth.users values ('${A}'), ('${B}');
    insert into public.profiles (id, handle, name) values ('${A}', 'anita', 'Anita Rao'), ('${B}', 'priya', 'Priya Sharma');
    insert into public.event_types (id, host_id, slug, title, duration_min) values
      ('10000000-0000-0000-0000-000000000001', '${A}', 'intro', 'Intro call', 30),
      ('10000000-0000-0000-0000-000000000002', '${B}', 'intro', 'Intro call', 30),
      ('10000000-0000-0000-0000-000000000003', '${B}', 'secret', 'Paused', 30);
    update public.event_types set active = false where slug = 'secret';
  `)
}, 60_000)

const book = (host: string, et: string, start: string, end: string, status = 'confirmed') =>
  db.query(
    `insert into public.bookings (host_id, event_type_id, guest_name, guest_email, start_utc, end_utc, status, manage_token_hash)
     values ($1, $2, 'Rahul Verma', 'rahul@example.com', $3, $4, $5, 'hash')`,
    [host, et, start, end, status],
  )

describe('schema 0001_init (real Postgres via PGlite)', () => {
  it('creates all tables with row-level security on', async () => {
    const r = await db.query<{ relname: string; relrowsecurity: boolean }>(
      `select relname, relrowsecurity from pg_class where relnamespace = 'public'::regnamespace and relkind = 'r' order by relname`,
    )
    expect(r.rows.map((x) => x.relname)).toEqual(['availability_overrides', 'availability_weekly', 'bookings', 'event_types', 'events', 'profiles'])
    expect(r.rows.every((x) => x.relrowsecurity)).toBe(true)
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

  it('guests (anon) see public profiles and active meetings only, and no bookings', async () => {
    const p = await as<{ handle: string }>('anon', null, `select handle from public.profiles order by handle`)
    expect(p.rows.map((r) => r.handle)).toEqual(['anita', 'priya'])
    const e = await as<{ slug: string }>('anon', null, `select slug from public.event_types where host_id = $1`, [B])
    expect(e.rows.map((r) => r.slug)).toEqual(['intro']) // paused 'secret' is hidden
    const b = await as('anon', null, `select * from public.bookings`)
    expect(b.rows).toHaveLength(0)
    await expect(as('anon', null, `insert into public.bookings (host_id, event_type_id, guest_name, guest_email, start_utc, end_utc, manage_token_hash)
      values ('${A}', '10000000-0000-0000-0000-000000000001', 'Hacker', 'h@x.io', now(), now() + interval '1 hour', 'h')`)).rejects.toThrow(/row-level security/)
  })

  it('hosts see only their own bookings and cannot edit other profiles', async () => {
    const mine = await as<{ host_id: string }>('authenticated', A, `select host_id from public.bookings`)
    expect(mine.rows.length).toBeGreaterThan(0)
    expect(mine.rows.every((r) => r.host_id === A)).toBe(true)
    const r = await as('authenticated', A, `update public.profiles set name = 'Hacked' where id = '${B}'`)
    expect(r.affectedRows).toBe(0)
  })

  it('analytics events: anyone can add, nobody can read from the browser', async () => {
    await as('anon', null, `insert into public.events (name, session, width) values ('page_viewed', 'abc12345', 'phone')`)
    const r = await as('anon', null, `select * from public.events`)
    expect(r.rows).toHaveLength(0)
  })
})
