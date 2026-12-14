// Host function "host-actions": cancel a booking and its Google event. Checks the host's own session inside
// (deployed with --no-verify-jwt like the others). Logic: _shared/host-api.ts
import { calendars, hostDeps } from '../_shared/db.ts'
import { hostActions } from '../_shared/host-api.ts'
import { jsonEndpoint } from '../_shared/http.ts'

const log = (line: Record<string, unknown>) => console.log(JSON.stringify({ fn: 'host-actions', ...line }))
Deno.serve(jsonEndpoint('host-actions', (body, req) => hostActions(body, req.headers.get('Authorization'), hostDeps(calendars(), log))))

