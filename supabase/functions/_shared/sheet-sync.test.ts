// The bookings sheet against a small in-memory Google Sheet: every change lands in the right row, nothing twice, and the
// host's own columns are never touched.
import { describe, expect, it } from 'vitest'
import { appendSheetRows, setSheetNote, setSheetStatus, syncSheetRows, upsertSheetRow, type GoogleDeps } from './google.ts'
import { FIXED_COLS, SHEET_HEADER, sheetRow, type SheetBooking } from './sheet-row.ts'

const plain = (v: string) => v.replace(/^'/, '') // Sheets hides the leading apostrophe
const colOf = (s: string) => s.charCodeAt(0) - 65

function fakeSheet(header: string[]) {
  const cells: string[][] = [[...header]]
  const calls: string[] = []
  const put = (range: string, values: string[][]) => {
    const [, c, r] = /!([A-Z])(\d+)/.exec(range)!
    values.forEach((row, i) => row.forEach((v, j) => {
      const y = Number(r) - 1 + i
      cells[y] ??= []
      cells[y][colOf(c) + j] = plain(v)
    }))
  }
  const fetch = (async (u: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(String(u))
    const path = decodeURIComponent(url.pathname)
    const body = init?.body ? JSON.parse(String(init.body)) : null
    calls.push(`${init?.method ?? 'GET'} ${path.split('/values')[1] ?? path}`)
    const ok = (b: unknown) => new Response(JSON.stringify(b), { status: 200 })
    if (path.endsWith('values:batchGet')) return ok({ valueRanges: [{ values: cells.map((r) => [r[0] ?? '']) }, { values: cells[0][15] ? [[cells[0][15]]] : undefined }] })
    if (path.endsWith('values:batchUpdate')) { for (const d of body.data) put(d.range, d.values); return ok({}) }
    if (path.endsWith(':append')) { for (const row of body.values) put(`Bookings!A${cells.length + 1}`, [row]); return ok({}) }
    if (init?.method === 'PUT') { put(body.range, body.values); return ok({}) }
    throw new Error(`unexpected ${path}`)
  }) as typeof globalThis.fetch
  return { cells, calls, g: { clientId: '', clientSecret: '', fetch } satisfies GoogleDeps }
}
const b = (id: string, o: Partial<SheetBooking> = {}): SheetBooking => ({
  id, status: 'confirmed', start: '2027-01-04T04:30:00Z', end: '2027-01-04T05:00:00Z', timeZone: 'Asia/Kolkata', meeting: 'Intro', guestName: 'Rahul', guestEmail: 'r@x.io',
  guestPhone: null, notes: null, meetUrl: 'https://zoom.us/j/1', source: 'whatsapp', createdAt: '2027-01-01T04:30:00Z', updatedAt: '2027-01-01T04:30:00Z', ...o,
})
const OLD_HEADER = SHEET_HEADER.slice(0, FIXED_COLS) // sheets made before host_notes existed

describe('bookings sheet', () => {
  it('a new booking is one call; a move and a cancel change that same row', async () => {
    const { cells, calls, g } = fakeSheet(OLD_HEADER)
    await appendSheetRows(g, 't', 's', [sheetRow(b('b1'))])
    expect(calls).toHaveLength(1)
    await appendSheetRows(g, 't', 's', [sheetRow(b('b2'))])
    await upsertSheetRow(g, 't', 's', sheetRow(b('b1', { start: '2027-01-05T04:30:00Z', end: '2027-01-05T05:00:00Z' })))
    await setSheetStatus(g, 't', 's', 'b2', 'Cancelled', '2027-01-02 10:00')
    expect(cells).toHaveLength(3)
    expect(cells[1].slice(0, 3)).toEqual(['b1', '2027-01-05', '10:00'])
    expect([cells[1][9], cells[2][9], cells[2][14]]).toEqual(['Confirmed', 'Cancelled', '2027-01-02 10:00'])
  })
  it('the private note goes to column P, adding its title to older sheets; later changes keep it', async () => {
    const { cells, g } = fakeSheet(OLD_HEADER)
    await appendSheetRows(g, 't', 's', [sheetRow(b('b1'))])
    expect(await setSheetNote(g, 't', 's', 'b1', '=HYPERLINK("evil")')).toBe(true)
    expect([cells[0][15], cells[1][15]]).toEqual(['host_notes', '=HYPERLINK("evil")']) // stored as text: it was sent with an apostrophe
    await upsertSheetRow(g, 't', 's', sheetRow(b('b1', { status: 'cancelled' })))
    expect(cells[1][15]).toContain('evil')
    await setSheetNote(g, 't', 's', 'b1', '')
    expect(cells[1][15]).toBe('')
    expect(await setSheetNote(g, 't', 's', 'gone', 'x')).toBe(false)
  })
  it('a host who already uses column P keeps it, also during a full sync', async () => {
    const { cells, g } = fakeSheet([...OLD_HEADER, 'fees paid'])
    await appendSheetRows(g, 't', 's', [sheetRow(b('b1'))])
    cells[1][15] = '500'
    expect(await setSheetNote(g, 't', 's', 'b1', 'note')).toBe(false)
    await syncSheetRows(g, 't', 's', [sheetRow(b('b1', { hostNote: 'note' })), sheetRow(b('b2', { hostNote: '' }))])
    expect([cells[0][15], cells[1][15]]).toEqual(['fees paid', '500'])
    expect(cells).toHaveLength(3)
  })
  it('a full sync repairs changed rows and adds missing ones, once', async () => {
    const { cells, g } = fakeSheet(OLD_HEADER)
    await appendSheetRows(g, 't', 's', [sheetRow(b('b1'))])
    cells[1][11] = '' // a lost link
    const all = [sheetRow(b('b1', { hostNote: 'Bring report' })), sheetRow(b('b2', { hostNote: '' }))]
    await syncSheetRows(g, 't', 's', all)
    await syncSheetRows(g, 't', 's', all)
    expect(cells.map((r) => r[0])).toEqual(['booking_id', 'b1', 'b2'])
    expect([cells[1][11], cells[0][15], cells[1][15]]).toEqual(['https://zoom.us/j/1', 'host_notes', 'Bring report'])
  })
})
