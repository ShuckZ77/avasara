// Guest function "book" (public: guests are not signed in; deployed with --no-verify-jwt). Logic: _shared/booking-api.ts
import { book } from '../_shared/booking-api.ts'
import { calendars, db, sheets } from '../_shared/db.ts'
import { jsonEndpoint } from '../_shared/http.ts'

const log = (line: Record<string, unknown>) => console.log(JSON.stringify({ fn: 'book', ...line }))
Deno.serve(jsonEndpoint('book', (body) => book(body, db, { now: () => new Date() }, calendars(), log, sheets())))
