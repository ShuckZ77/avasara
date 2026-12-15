// Public function "track": anonymous product events (deployed with --no-verify-jwt). Logic: _shared/track-api.ts
import { guardFor, saveEvents } from '../_shared/db.ts'
import { jsonEndpoint } from '../_shared/http.ts'
import { track } from '../_shared/track-api.ts'

const log = (line: Record<string, unknown>) => console.log(JSON.stringify({ fn: 'track', ...line }))
Deno.serve(jsonEndpoint('track', (body, req) => track(body, { guard: guardFor(req, log), save: saveEvents })))
