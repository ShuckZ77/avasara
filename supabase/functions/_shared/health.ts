// Health check: is the server up and can it reach the database? Returns no data about anyone.
// Pinged every 6 hours by .github/workflows/health.yml, which also keeps the free Supabase project from pausing
// (it pauses after about a week of low database activity: https://supabase.com/docs/guides/platform/free-project-pausing).
type OnOff = 'on' | 'off'
export interface HealthDeps { pingDb(): Promise<void>; now(): number; protection?(): Promise<{ limits: OnOff; botCheck: OnOff }> }

export async function health(deps: HealthDeps): Promise<{ status: number; body: { ok: boolean; db: 'ok' | 'down'; ms: number; limits?: OnOff; botCheck?: OnOff } }> {
  const t0 = deps.now()
  try {
    await deps.pingDb()
    const on = await deps.protection?.()
    return { status: 200, body: { ok: true, db: 'ok', ms: deps.now() - t0, ...on } }
  } catch {
    return { status: 503, body: { ok: false, db: 'down', ms: deps.now() - t0 } }
  }
}
