// Route chunks, loadable ahead of time. Pages are lazy (small first load); while the browser is idle we fetch
// the NEXT likely page so a click opens instantly instead of flashing a loading state. Skipped on Data Saver.
// https://developer.mozilla.org/docs/Web/API/Window/requestIdleCallback
export const pages = {
  landing: () => import('@/pages/Landing'),
  login: () => import('@/pages/Login'),
  dashboard: () => import('@/pages/Dashboard'),
  booking: () => import('@/pages/BookingPage'),
  embed: () => import('@/pages/Embed'),
  demo: () => import('@/pages/Demo'),
  notFound: () => import('@/pages/NotFound'),
  hostShell: () => import('@/components/host/HostShell'),
  bookings: () => import('@/pages/host/Bookings'),
  meetings: () => import('@/pages/host/Meetings'),
  hours: () => import('@/pages/host/Hours'),
  connect: () => import('@/pages/host/Connect'),
  insights: () => import('@/pages/host/Insights'),
  profile: () => import('@/pages/host/Profile'),
  setup: () => import('@/pages/host/Setup'),
  database: () => import('@/pages/Database'),
  manage: () => import('@/pages/ManageBooking'),
  coming: () => import('@/pages/Coming'),
  attending: () => import('@/pages/Attending'),
  privacy: () => import('@/pages/legal/Privacy'),
  terms: () => import('@/pages/legal/Terms'),
  status: () => import('@/pages/Status'),
  stats: () => import('@/pages/Stats'),
  developers: () => import('@/pages/Developers'),
  guideCalendly: () => import('@/pages/guides/CalendlyAlternative'),
  guideWhatsApp: () => import('@/pages/guides/WhatsAppBookingLink'),
  guideTutors: () => import('@/pages/guides/TutorsAndCoaches'),
  guideDoctors: () => import('@/pages/guides/DoctorsAndClinics'),
  guideMessages: () => import('@/pages/guides/AppointmentMessages'),
  guideGoogle: () => import('@/pages/guides/GoogleCalendarBookingPage'),
}
export type PageName = keyof typeof pages

/** Fetch these page chunks when the browser is idle (no-op on Data Saver; errors ignored: it is only a head start). */
export function preloadWhenIdle(names: PageName[]): () => void {
  const conn = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection
  if (conn?.saveData || !names.length) return () => {}
  const run = () => { for (const n of names) pages[n]().catch(() => {}) }
  if ('requestIdleCallback' in window) {
    const id = window.requestIdleCallback(run, { timeout: 2500 })
    return () => window.cancelIdleCallback(id)
  }
  const id = setTimeout(run, 1200)
  return () => clearTimeout(id)
}

/** The next likely pages from where the visitor is now. */
export function nextPages(pathname: string, signedIn: boolean): PageName[] {
  if (pathname === '/' || pathname === '/login') return signedIn ? ['hostShell', 'dashboard'] : ['login', 'demo']
  if (pathname === '/setup') return ['hostShell', 'dashboard']
  if (pathname === '/app' || pathname.startsWith('/app/')) return ['dashboard', 'bookings', 'meetings', 'hours', 'profile', 'insights']
  return []
}
