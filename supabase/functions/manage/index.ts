// Guest function "manage" (public: guests are not signed in; deployed with --no-verify-jwt). Logic: _shared/booking-api.ts
import { manage } from '../_shared/booking-api.ts'
import { calendars, db, guardFor, sheets, SITE_URL } from '../_shared/db.ts'
import { jsonEndpoint } from '../_shared/http.ts'

const log = (line: Record<string, unknown>) => console.log(JSON.stringify({ fn: 'manage', ...line }))
Deno.serve(jsonEndpoint('manage', (body, req) => manage(body, db, { now: () => new Date(), site: SITE_URL }, calendars(), log, sheets(), guardFor(req, log))))
