// Public health check (no data, no auth; deployed with --no-verify-jwt). Any page may read it: our status page does. Logic: _shared/health.ts
import { brokenCalendars, googleSetup, protection, sb } from '../_shared/db.ts'
import { health } from '../_shared/health.ts'

Deno.serve(async () => {
  const r = await health({
    // One tiny indexed read: proves the database answers (and counts as activity).
    pingDb: async () => { const { error } = await sb.from('profiles').select('id').limit(1); if (error) throw error },
    protection,
    brokenCalendars,
    googleSetup,
    now: () => Date.now(),
  })
  console.log(JSON.stringify({ fn: 'health', status: r.status, ms: r.body.ms }))
  return new Response(JSON.stringify(r.body), { status: r.status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', 'Access-Control-Allow-Origin': '*' } })
})
