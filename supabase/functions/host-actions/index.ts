// Signed-in function "host-actions": the host's cancel, move, "Book next" and private note (_shared/host-api.ts), deleting the account
// (_shared/account-api.ts), the meetings a person booked with others, "I'm attending" (_shared/attending-api.ts), and the
// host's alert devices (_shared/push-api.ts), "Still coming?" links (_shared/coming-api.ts). Checks the host's own session inside
// (deployed with --no-verify-jwt like the others). Logic: _shared/host-api.ts
import { deleteAccount } from '../_shared/account-api.ts'
import { attending } from '../_shared/attending-api.ts'
import { comingLinks } from '../_shared/coming-api.ts'
import { accountDeps, attendingDeps, calendars, comingLinkDeps, hostDeps, pushDeps } from '../_shared/db.ts'
import { hostActions, hostBook, hostChange, removedInGoogle } from '../_shared/host-api.ts'
import { jsonEndpoint } from '../_shared/http.ts'
import { pushApi } from '../_shared/push-api.ts'

const log = (line: Record<string, unknown>) => console.log(JSON.stringify({ fn: 'host-actions', ...line }))
Deno.serve(jsonEndpoint('host-actions', (body, req) => {
  const auth = req.headers.get('Authorization')
  const action = (body as { action?: unknown } | null)?.action
  if (typeof action === 'string' && action.startsWith('attending')) return attending(body as Record<string, unknown>, auth, attendingDeps(req, log))
  if (typeof action === 'string' && action.startsWith('push-')) return pushApi(body, auth, pushDeps)
  if (action === 'delete-account') return deleteAccount(body as Record<string, unknown>, auth, accountDeps(log))
  // The host opens or moves their own booking, or books for a guest: the same parts as "I'm attending", but checked as the host.
  if (action === 'host-get' || action === 'host-move' || action === 'host-book') return (action === 'host-book' ? hostBook : hostChange)(body, auth, { ...attendingDeps(req, log), userFromJwt: hostDeps(calendars(), log).userFromJwt })
  if (action === 'coming-links') return comingLinks(body, auth, comingLinkDeps)
  if (action === 'removed-in-google') return removedInGoogle(auth, hostDeps(calendars(), log))
  return hostActions(body, auth, hostDeps(calendars(), log))
}))

