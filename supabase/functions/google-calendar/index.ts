// Host function "google-calendar": connect (store the encrypted calendar grant) or disconnect (revoke + delete).
// Needs the host's own Supabase session token (Authorization: Bearer ...); checked inside, so deployed with
// --no-verify-jwt like the others. Logic: _shared/connect-api.ts
import { googleCalendar } from '../_shared/connect-api.ts'
import { connectDeps } from '../_shared/db.ts'
import { jsonEndpoint } from '../_shared/http.ts'
import { AvasaraError } from '../_shared/core/model.ts'

Deno.serve(jsonEndpoint('google-calendar', async (body, req) => {
  const deps = await connectDeps()
  if (!deps) throw new AvasaraError('AVA-1002', 'Google Calendar is not set up on this server yet.')
  return googleCalendar(body, req.headers.get('Authorization'), deps)
}))
