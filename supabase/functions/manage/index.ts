// Guest function "manage" (public: guests are not signed in; deployed with --no-verify-jwt). Logic: _shared/booking-api.ts,
// and _shared/coming-api.ts for "Still coming?"
import { manage } from '../_shared/booking-api.ts'
import { coming } from '../_shared/coming-api.ts'
import { calendars, comingToken, db, guardFor, sheets, SITE_URL } from '../_shared/db.ts'
import { jsonEndpoint } from '../_shared/http.ts'

const log = (line: Record<string, unknown>) => console.log(JSON.stringify({ fn: 'manage', ...line }))
Deno.serve(jsonEndpoint('manage', (body, req) => {
  const clock = { now: () => new Date(), site: SITE_URL }
  if (String((body as { action?: unknown } | null)?.action).startsWith('coming-')) return coming(body, { db, clock, calendars: calendars(), log, sheets: sheets(), guard: guardFor(req, log), token: comingToken })
  return manage(body, db, clock, calendars(), log, sheets(), guardFor(req, log))
}))
