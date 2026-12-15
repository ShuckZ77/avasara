// Signed-in function "host-actions": the host's cancel and private note (_shared/host-api.ts), and the meetings a
// person booked with others, "I'm attending" (_shared/attending-api.ts). Checks the host's own session inside
// (deployed with --no-verify-jwt like the others). Logic: _shared/host-api.ts
import { attending } from '../_shared/attending-api.ts'
import { attendingDeps, calendars, hostDeps } from '../_shared/db.ts'
import { hostActions } from '../_shared/host-api.ts'
import { jsonEndpoint } from '../_shared/http.ts'

const log = (line: Record<string, unknown>) => console.log(JSON.stringify({ fn: 'host-actions', ...line }))
Deno.serve(jsonEndpoint('host-actions', (body, req) => {
  const auth = req.headers.get('Authorization')
  const action = (body as { action?: unknown } | null)?.action
  return typeof action === 'string' && action.startsWith('attending')
    ? attending(body as Record<string, unknown>, auth, attendingDeps(req, log))
    : hostActions(body, auth, hostDeps(calendars(), log))
}))

