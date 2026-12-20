// Health check: is the server up and can it reach the database? Returns no data about anyone.
// Pinged every 6 hours by .github/workflows/health.yml, which also keeps the free Supabase project from pausing
// (it pauses after about a week of low database activity: https://supabase.com/docs/guides/platform/free-project-pausing).
type OnOff = 'on' | 'off'
export interface HealthDeps {
  pingDb(): Promise<void>
  now(): number
  protection?(): Promise<{ limits: OnOff; botCheck: OnOff }>
  /** How many hosts' Google connections are broken (revoked or expired). Only "ok" or "broken" is shown: the page is public. */
  brokenCalendars?(): Promise<number>
}

export async function health(deps: HealthDeps): Promise<{ status: number; body: { ok: boolean; db: 'ok' | 'down'; ms: number; limits?: OnOff; botCheck?: OnOff; calendars?: 'ok' | 'broken' } }> {
  const t0 = deps.now()
  try {
    await deps.pingDb()
    const on = await deps.protection?.()
    // The server is up either way; the 6-hourly check (health.yml) fails on "broken" so the owner gets GitHub's email.
    const broken = deps.brokenCalendars ? await deps.brokenCalendars() : undefined
    const calendars = broken === undefined ? {} : { calendars: broken > 0 ? 'broken' as const : 'ok' as const }
    return { status: 200, body: { ok: true, db: 'ok', ms: deps.now() - t0, ...on, ...calendars } }
  } catch {
    return { status: 503, body: { ok: false, db: 'down', ms: deps.now() - t0 } }
  }
}
