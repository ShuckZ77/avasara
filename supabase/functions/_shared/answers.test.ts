// A guest's answers on their way out of the database: the invite, the sheet, the API. They are words of a stranger, so
// they stay plain text everywhere, and they never reach a log line or an alert.
import { describe, expect, it } from 'vitest'
import { book, manage, type BookingRecord, type Calendars, type Db, type Sheets } from './booking-api.ts'
import { inviteFor } from './calendar-sync.ts'
import type { HostData } from './core/scheduling.ts'
import { answersText } from './core/questions.ts'
import { appendSheetRows, syncSheetRows, upsertSheetRow, type GoogleDeps } from './google.ts'
import { noGuard } from './guard.ts'
import { jsonEndpoint } from './http.ts'
import { publicApi } from './public-api.ts'
import { alertFor } from './push-alert.ts'
import { FIXED_COLS, SHEET_HEADER, sheetRow, type SheetBooking } from './sheet-row.ts'

const H = '11111111-1111-4111-8111-111111111111'
const clock = { now: () => new Date('2027-01-04T02:30:00Z') }
const SCRIPT = '<script>alert(1)</script>'
const FORMULA = '=HYPERLINK("http://evil","x")'
const question = (id: string, label: string, type = 'long') => ({ id, type, label, required: true })

function setup(questions: unknown[]) {
  const rows: BookingRecord[] = [], logs: string[] = [], told: SheetBooking[] = [], sheet: SheetBooking[] = [], invites: string[] = []
  const host = (): HostData => ({
    profile: { id: H, handle: 'anita', name: 'Anita Rao', headline: null, time_zone: 'Asia/Kolkata', place: null, role: 'host', created_at: '' },
    eventTypes: [{ id: 'e1', host_id: H, slug: 'intro', title: 'Intro', description: null, meeting: 'Google Meet', duration_min: 30, interval_min: null, buffer_before_min: 0, buffer_after_min: 0, min_notice_min: 0, window_days: 60, daily_cap: null, active: true, created_at: '', change_notice_min: 0, questions }],
    weekly: [1, 2, 3, 4, 5].map((weekday) => ({ host_id: H, weekday, start_min: 540, end_min: 720 })), overrides: [], bookings: [],
  })
  const db: Db = {
    hostByHandle: async () => host(), hostById: async () => host(),
    bookingById: async (id) => rows.find((r) => r.id === id) ?? null,
    insertBooking: async (r) => { rows.push({ ...r, created_at: clock.now().toISOString(), google_event_id: null, meet_url: null, coming_start: null }) },
    updateBooking: async (id, patch) => { Object.assign(rows.find((r) => r.id === id)!, patch) },
  }
  const calendars: Calendars = { forHost: async () => ({ busy: async () => [], create: async (e) => { invites.push(e.description ?? ''); return { id: 'g1', meetUrl: null } }, move: async () => {}, cancel: async () => 'removed' }) }
  const sheets: Sheets = { forHost: async () => ({ upsert: async (b) => { sheet.push(b) }, setStatus: async () => {} }), notify: async (_h, _k, b) => { told.push(b) } }
  const log = (line: Record<string, unknown>) => { logs.push(JSON.stringify(line)) }
  return { rows, logs, told, sheet, invites, db, calendars, sheets, log }
}
const input = (answers: unknown) => ({ handle: 'anita', eventSlug: 'intro', start: '2027-01-05T04:30:00.000Z', guest: { name: 'Rahul Verma', email: 'rahul@example.com', answers } })

describe('answers on the way out', () => {
  it('one line each; a question mark needs no colon after it', () => {
    expect(answersText([{ q: 'Which class?', a: '9' }, { q: 'Topic', a: 'Algebra' }])).toBe('Which class? 9\nTopic: Algebra')
    expect(answersText(null)).toBe('')
  })
  it('the invite shows them after the notes, escaped', () => {
    const b = { id: 'b', guest_name: 'Rahul Verma', guest_email: 'r@x.io', guest_phone: '+91 98765 43210', notes: 'Hello', answers: [{ q: `${SCRIPT}?`, a: `a\n${SCRIPT}` }] } as BookingRecord
    const d = inviteFor(b, { title: 'Intro', meeting: 'Google Meet' }, 'Anita Rao', null).description!
    expect(d).toContain("Rahul's notes: Hello<br>&lt;script&gt;alert(1)&lt;/script&gt;? a<br>&lt;script&gt;alert(1)&lt;/script&gt;<br>Rahul's phone:")
    expect(d).not.toContain('<script')
    expect(inviteFor({ ...b, answers: null }, { title: 'Intro', meeting: 'Google Meet' }, 'Anita Rao', null).description).toContain("Hello<br>Rahul's phone")
  })
  it('very long answers are cut in the invite, never in the middle of an emoji', () => {
    const b = { id: 'b', guest_name: 'R', guest_email: 'r@x.io', guest_phone: null, notes: null, answers: Array.from({ length: 5 }, () => ({ q: 'X', a: '😀'.repeat(500) })) } as unknown as BookingRecord
    const d = inviteFor(b, { title: 'Intro', meeting: 'Google Meet' }, 'Anita', null).description!
    expect(d.length).toBeLessThan(3300)
    expect(d).toContain('… (the rest is in Avasara)')
    expect(d).not.toMatch(/\p{Surrogate}/u)
  })
  it('five long answers go through the real endpoint; 20 KB is refused; no answer in any log line or alert', async () => {
    const ids = ['aaaa', 'bbbb', 'cccc', 'dddd', 'eeee']
    const s = setup(ids.map((id) => question(id, 'Secret question')))
    const handler = jsonEndpoint('book', (body) => book(body, s.db, clock, s.calendars, s.log, s.sheets, noGuard), s.log)
    const post = (answers: unknown) => handler(new Request('http://x/book', { method: 'POST', body: JSON.stringify(input(answers)) }))
    const long = Object.fromEntries(ids.map((id) => [id, 'Private-words '.repeat(71)]))
    expect((await post(Object.fromEntries(ids.map((id) => [id, 'x'.repeat(4000)])))).status).toBe(413)
    expect((await post({ ...long, zzzz: 'x' })).status).toBe(409)
    const res = await post(long)
    expect(res.status).toBe(200)
    const { id, token } = await res.json() as { id: string; token: string }
    expect(s.rows[0].answers).toHaveLength(5)
    expect(s.sheet[0].answers).toHaveLength(5)
    expect(s.invites[0]).toContain('Secret question: Private-words')
    expect((await manage({ action: 'get', id, token }, s.db, clock)).answers).toHaveLength(5)
    await manage({ action: 'cancel', id, token }, s.db, clock, s.calendars, s.log, s.sheets)
    expect(s.sheet[1]).toMatchObject({ status: 'cancelled', answers: s.rows[0].answers })
    expect(s.logs.join()).not.toMatch(/Private-words|Secret question/)
    expect(s.told.map((b) => JSON.stringify(alertFor('new', b))).join()).not.toMatch(/Private-words|Secret question/)
  })
  it('the API lists them with the guest, and always as a list', async () => {
    const s = setup([question('aaaa', 'Topic')])
    await book(input({ aaaa: 'Algebra' }), s.db, clock)
    s.rows.push({ ...s.rows[0], id: 'older', answers: undefined })
    const api = publicApi(() => ({ db: s.db, clock, calendars: s.calendars, sheets: s.sheets, guard: noGuard, log: s.log, keyOwner: async () => ({ keyId: 'k', hostId: H, scope: 'read' as const }), listBookings: async () => s.rows, joinLinks: async () => new Map() }), s.log)
    const r = await (await api(new Request('http://x/v1/bookings', { headers: { Authorization: `Bearer avk_${'a'.repeat(64)}` } }))).json() as { bookings: { guest: { answers: unknown } }[] }
    expect(r.bookings.map((b) => b.guest.answers)).toEqual([[{ question: 'Topic', answer: 'Algebra' }], []])
  })
})

describe('the sheet\'s answers column (Q)', () => {
  /** A small Google Sheet, `width` columns wide. An empty cell is undefined; null in a request leaves a cell alone. */
  function fakeSheet(header: string[], width = 26) {
    const cells: (string | undefined)[][] = [[...header]]
    const calls: string[] = []
    const put = (range: string, values: (string | null)[][]) => {
      const [, c, r] = /!([A-Z])(\d+)/.exec(range)!
      values.forEach((row, i) => row.forEach((v, j) => { if (v !== null) (cells[Number(r) - 1 + i] ??= [])[c.charCodeAt(0) - 65 + j] = v.replace(/^'/, '') }))
    }
    const fetch = (async (u: string, init?: RequestInit) => {
      const url = new URL(u), path = decodeURIComponent(url.pathname), body = init?.body ? JSON.parse(String(init.body)) : null
      calls.push(path.split('/values')[1])
      // Google refuses to write outside the sheet.
      const last = (range: string, row: unknown[]) => /!([A-Z])/.exec(range)![1].charCodeAt(0) - 65 + row.length
      const writes: { range: string; values: unknown[][] }[] = body ? body.data ?? [{ range: 'B!A1', ...body }] : []
      if (writes.some((w) => w.values.some((row) => last(w.range, row) > width))) return Response.json({ error: { message: 'exceeds grid limits' } }, { status: 400 })
      if (path.endsWith('values:batchGet')) return Response.json({ valueRanges: url.searchParams.getAll('ranges').map((r) => ({ values: r.endsWith('A:A') ? cells.map((x) => [x[0] ?? '']) : [cells[0]] })) })
      if (path.endsWith('values:batchUpdate')) for (const d of body.data) put(d.range, d.values)
      else if (path.endsWith(':append')) for (const row of body.values) put(`Bookings!A${cells.length + 1}`, [row])
      else put(body.range, body.values)
      return Response.json({})
    }) as typeof globalThis.fetch
    return { cells, calls, g: { clientId: '', clientSecret: '', fetch } satisfies GoogleDeps }
  }
  const b = (id: string, o: Partial<SheetBooking> = {}) => sheetRow({
    id, status: 'confirmed', start: '2027-01-04T04:30:00Z', end: '2027-01-04T05:00:00Z', timeZone: 'Asia/Kolkata', meeting: 'Intro', guestName: 'Rahul', guestEmail: 'r@x.io',
    guestPhone: null, notes: null, meetUrl: null, source: null, createdAt: '2027-01-01T04:30:00Z', updatedAt: '2027-01-01T04:30:00Z', ...o,
  })
  const answers = [{ q: 'Which class?', a: '9' }, { q: '=1+1', a: FORMULA }]
  const TEXT = `Which class? 9\n=1+1: ${FORMULA}`
  const OLD = SHEET_HEADER.slice(0, FIXED_COLS)

  it('is the last column, as plain text, and only there when something was answered', () => {
    expect(SHEET_HEADER[16]).toBe('answers')
    expect(b('b1')).toHaveLength(FIXED_COLS)
    expect(b('b1', { answers: [{ q: FORMULA, a: 'x' }] })[16]).toBe(`'${FORMULA}: x`)
    expect(b('b1', { hostNote: 'mine', answers })[15]).toBe("'mine")
  })
  it('a new booking adds the title to an older sheet; a move leaves the answers and the note alone', async () => {
    const { cells, g } = fakeSheet(OLD)
    await upsertSheetRow(g, 't', 's', b('b1', { answers }))
    expect([cells[0][16], cells[1][16], cells[1][15]]).toEqual(['answers', TEXT, ''])
    cells[1][15] = 'my note'
    await upsertSheetRow(g, 't', 's', b('b1', { answers, status: 'cancelled' }))
    expect([cells[1][9], cells[1][15], cells[1][16]]).toEqual(['Cancelled', 'my note', TEXT])
    expect(cells).toHaveLength(2)
  })
  it('a host who already uses column Q keeps it', async () => {
    const { cells, g } = fakeSheet([...OLD, 'host_notes', 'fees'])
    await upsertSheetRow(g, 't', 's', b('b1', { answers }))
    expect(cells[1][16]).toBeUndefined()
    cells[1][16] = '500'
    await syncSheetRows(g, 't', 's', [b('b1', { answers, hostNote: 'n' }), b('b2', { answers, hostNote: '' })])
    expect([cells[0][16], cells[1][15], cells[1][16], cells[2][16]]).toEqual(['fees', 'n', '500', undefined])
  })
  it('"Update now" fills it, also when column P belongs to the host', async () => {
    const { cells, g } = fakeSheet([...OLD, 'paid'])
    await appendSheetRows(g, 't', 's', [b('b1')])
    cells[1][15] = 'yes'
    await syncSheetRows(g, 't', 's', [b('b1', { answers, hostNote: 'n' }), b('b2', { answers, hostNote: 'n' })])
    expect([cells[0][15], cells[0][16], cells[1][15], cells[1][16], cells[2][15], cells[2][16]]).toEqual(['paid', 'answers', 'yes', TEXT, undefined, TEXT])
  })
  it('a host who deleted the empty columns still gets every booking, without the answers', async () => {
    for (const width of [FIXED_COLS, FIXED_COLS + 1]) {
      const { cells, g } = fakeSheet(OLD, width)
      await upsertSheetRow(g, 't', 's', b('b1', { answers }))
      await syncSheetRows(g, 't', 's', [b('b1', { answers, hostNote: 'n', status: 'cancelled' }), b('b2', { answers, hostNote: 'n' })])
      expect(cells.map((r) => r[0])).toEqual(['booking_id', 'b1', 'b2'])
      expect([cells[1][9], cells[1][15]]).toEqual(['Cancelled', width > FIXED_COLS ? 'n' : undefined])
    }
  })
  it('no answers anywhere: nothing about column Q is written', async () => {
    const { cells, g } = fakeSheet(OLD)
    await syncSheetRows(g, 't', 's', [b('b1', { hostNote: '' })])
    expect(cells[0][16]).toBeUndefined()
  })
})
