// Guest function "manage" (public: guests are not signed in; deployed with --no-verify-jwt). Logic: _shared/booking-api.ts
import { manage } from '../_shared/booking-api.ts'
import { db } from '../_shared/db.ts'
import { jsonEndpoint } from '../_shared/http.ts'

Deno.serve(jsonEndpoint('manage', (body) => manage(body, db, { now: () => new Date() })))
