// Health check: is the server up and can it reach the database? Returns no data about anyone.
// Pinged by .github/workflows/health.yml (asks for every 6 hours; GitHub really runs it about twice a day), which also
// keeps the free Supabase project from pausing (it pauses after about a week of low database activity: https://supabase.com/docs/guides/platform/free-project-pausing).
type OnOff = 'on' | 'off'
export interface HealthDeps {
  pingDb(): Promise<void>
  now(): number
  protection?(): Promise<{ limits: OnOff; botCheck: OnOff }>
  /** When each broken Google connection broke (revoked or expired). The page shows only "ok"/"broken" and whether to
   *  alert now, never how many or whose: it is public. */
  brokenCalendars?(): Promise<Date[]>
  /** Does Google accept our own app secret? undefined: couldn't tell. Never throws. */
  googleSetup?(): Promise<boolean | undefined>
}

const HOUR = 3_600_000
/** The check emails the owner (by failing) only at the moments to act: in the first 20 hours after a break, and in the 20
 *  hours after booking pauses (48 h). GitHub runs it late: real gaps were up to 18.6 hours (Dec 2026), so a shorter window
 *  could be skipped. The price: an extra email or two when it runs on time. */
export const alertNow = (since: Date[], now: number) =>
  since.some((d) => { const h = (now - d.getTime()) / HOUR; return h < 20 || (h >= 48 && h < 68) })

export async function health(deps: HealthDeps): Promise<{ status: number; body: { ok: boolean; db: 'ok' | 'down'; ms: number; limits?: OnOff; botCheck?: OnOff; calendars?: 'ok' | 'broken'; calendarsAlert?: boolean; googleSetup?: 'ok' | 'wrong' } }> {
  const t0 = deps.now()
  try {
    const google = deps.googleSetup?.() // started now, but not part of `ms`: that is our own server and database
    const [on, broken] = await Promise.all([deps.protection?.(), deps.brokenCalendars?.(), deps.pingDb()])
    const ms = deps.now() - t0
    // The server is up either way; the check (health.yml) fails on calendarsAlert or googleSetup so the owner gets GitHub's email.
    const setup = await google
    const calendars = broken === undefined ? {} : broken.length ? { calendars: 'broken' as const, calendarsAlert: alertNow(broken, deps.now()) } : { calendars: 'ok' as const }
    return { status: 200, body: { ok: true, db: 'ok', ms, ...on, ...calendars, ...(setup === undefined ? {} : { googleSetup: setup ? 'ok' as const : 'wrong' as const }) } }
  } catch {
    return { status: 503, body: { ok: false, db: 'down', ms: deps.now() - t0 } }
  }
}
