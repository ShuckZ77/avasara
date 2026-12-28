// Health check: is the server up and can it reach the database? Returns no data about anyone.
// Pinged every 6 hours by .github/workflows/health.yml, which also keeps the free Supabase project from pausing
// (it pauses after about a week of low database activity: https://supabase.com/docs/guides/platform/free-project-pausing).
type OnOff = 'on' | 'off'
export interface HealthDeps {
  pingDb(): Promise<void>
  now(): number
  protection?(): Promise<{ limits: OnOff; botCheck: OnOff }>
  /** When each broken Google connection broke (revoked or expired). The page shows only "ok"/"broken" and whether to
   *  alert now, never how many or whose: it is public. */
  brokenCalendars?(): Promise<Date[]>
}

const HOUR = 3_600_000
/** The 6-hourly check emails the owner (by failing) only at the moments to act: in the first 7 hours after a break,
 *  and in the 7 hours after booking pauses (48 h). 7-hour windows so a late GitHub run can't skip one; at worst two emails. */
export const alertNow = (since: Date[], now: number) =>
  since.some((d) => { const h = (now - d.getTime()) / HOUR; return h < 7 || (h >= 48 && h < 55) })

export async function health(deps: HealthDeps): Promise<{ status: number; body: { ok: boolean; db: 'ok' | 'down'; ms: number; limits?: OnOff; botCheck?: OnOff; calendars?: 'ok' | 'broken'; calendarsAlert?: boolean } }> {
  const t0 = deps.now()
  try {
    await deps.pingDb()
    const on = await deps.protection?.()
    // The server is up either way; the 6-hourly check (health.yml) fails on calendarsAlert so the owner gets GitHub's email.
    const broken = deps.brokenCalendars ? await deps.brokenCalendars() : undefined
    const calendars = broken === undefined ? {} : broken.length ? { calendars: 'broken' as const, calendarsAlert: alertNow(broken, deps.now()) } : { calendars: 'ok' as const }
    return { status: 200, body: { ok: true, db: 'ok', ms: deps.now() - t0, ...on, ...calendars } }
  } catch {
    return { status: 503, body: { ok: false, db: 'down', ms: deps.now() - t0 } }
  }
}
