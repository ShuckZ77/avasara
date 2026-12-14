// Guest function "book" (public: guests are not signed in; deployed with --no-verify-jwt). Logic: _shared/booking-api.ts
import { book } from '../_shared/booking-api.ts'
import { db } from '../_shared/db.ts'
import { jsonEndpoint } from '../_shared/http.ts'

Deno.serve(jsonEndpoint('book', (body) => book(body, db, { now: () => new Date() })))
