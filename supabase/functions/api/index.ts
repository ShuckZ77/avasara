// The public API (deployed with --no-verify-jwt: it checks the host's own API key). Logic: _shared/public-api.ts
import { apiDeps, calendars, db, guardFor, sheets, SITE_URL } from '../_shared/db.ts'
import { publicApi } from '../_shared/public-api.ts'

const log = (line: Record<string, unknown>) => console.log(JSON.stringify(line))
Deno.serve(publicApi((req) => ({ ...apiDeps, db, calendars: calendars(), sheets: sheets(), clock: { now: () => new Date(), site: SITE_URL }, guard: guardFor(req, log), log }), log))
