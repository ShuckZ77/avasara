// Guest function "slots" (public: guests are not signed in; deployed with --no-verify-jwt). Logic: _shared/booking-api.ts
import { slotsOrPage } from '../_shared/booking-api.ts'
import { calendars, db, guardFor } from '../_shared/db.ts'
import { jsonEndpoint } from '../_shared/http.ts'

const log = (line: Record<string, unknown>) => console.log(JSON.stringify({ fn: 'slots', ...line }))
Deno.serve(jsonEndpoint('slots', (body, req) => slotsOrPage(body, db, { now: () => new Date() }, calendars(), log, guardFor(req, log))))
