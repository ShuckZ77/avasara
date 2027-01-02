// Guest function "book" (public: guests are not signed in; deployed with --no-verify-jwt). Logic: _shared/booking-api.ts
import { book } from '../_shared/booking-api.ts'
import { calendars, db, guardFor, guestGoogle, SITE_URL, sheets } from '../_shared/db.ts'
import { jsonEndpoint } from '../_shared/http.ts'

const log = (line: Record<string, unknown>) => console.log(JSON.stringify({ fn: 'book', ...line }))
Deno.serve(jsonEndpoint('book', (body, req) => book(body, db, { now: () => new Date(), site: SITE_URL }, calendars(), log, sheets(), guardFor(req, log), { google: guestGoogle })))
