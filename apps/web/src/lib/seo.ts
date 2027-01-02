// Titles and descriptions of the public pages, in one place: used by the browser (tab title while you click around)
// and by the build (static-text.ts: each page's own HTML, sitemap.xml and llms.txt).
// Canonical addresses: https://developers.google.com/search/docs/crawling-indexing/consolidate-duplicate-urls

export interface PageInfo {
  title: string
  description: string
  /** Last real change to the page's words (sitemap). */
  updated: string
}

export const PUBLIC_PAGES: Record<string, PageInfo> = {
  '/': {
    title: 'Avasara: free booking link for Google Calendar and WhatsApp',
    description: "Share one link and people pick a time you're free. It lands in your Google Calendar with a Meet link, so “Does Tuesday work?” can retire. Free and open source.",
    updated: '2027-01-02',
  },
  '/guides/calendly-alternative': {
    title: 'Free Calendly alternative, open source, compared | Avasara',
    description: 'Is Calendly free? One event type is. Compare the free plans of Calendly, Cal.com, Google Calendar and Avasara, and when each is the better choice.',
    updated: '2027-01-02',
  },
  '/guides/whatsapp-booking-link': {
    title: 'WhatsApp appointment booking with a free link | Avasara',
    description: 'Let people book a time from WhatsApp with one free link. No bot, no WhatsApp API and no app for your guests. Each booking goes to your Google Calendar.',
    updated: '2027-01-02',
  },
  '/guides/tutors-and-coaches': {
    title: 'Demo class booking link for tutors and coaches | Avasara',
    description: 'A free booking link for tutors and coaches: demo classes, one-to-one classes, doubt sessions and parent calls, with a list in your own Google Sheet.',
    updated: '2027-01-02',
  },
  '/guides/doctors-and-clinics': {
    title: 'Appointment booking link for doctors | Avasara',
    description: 'A simple appointment link for individual doctors, therapists and small clinics: in person, by phone or on video. What it does, and what it is not for.',
    updated: '2027-01-02',
  },
  '/guides/appointment-messages': {
    title: 'Appointment messages to copy for WhatsApp and SMS | Avasara',
    description: 'Ready-to-send appointment messages for clients, patients and parents: confirm, remind, move, cancel and missed visits. Short, polite, free to copy.',
    updated: '2027-01-02',
  },
  '/guides/google-calendar-booking-page': {
    title: 'Google Calendar appointment schedule: free limits | Avasara',
    description: "What a free Google account's booking page can and can't do, how to set it up on a computer, and when a separate booking link is worth it.",
    updated: '2027-01-02',
  },
  '/developers': {
    title: 'Booking API and website embed | Avasara',
    description: 'Show a booking page on any website with two lines, or use the free REST API to read free times and make, move or cancel bookings.',
    updated: '2027-01-02',
  },
  '/status': {
    title: 'Is Avasara working? Live status | Avasara',
    description: 'See whether Avasara booking pages, free times and Google Calendar are working right now, and how to get help.',
    updated: '2027-01-02',
  },
  '/privacy': {
    title: 'Privacy Policy | Avasara',
    description: 'What Avasara collects, why, how Google data is used and protected, and your choices.',
    updated: '2027-01-02',
  },
  '/terms': {
    title: 'Terms of Use | Avasara',
    description: 'The plain-language terms for using Avasara as a host or a guest.',
    updated: '2026-12-14',
  },
}
export const GUIDES = Object.keys(PUBLIC_PAGES).filter((p) => p.startsWith('/guides/'))

/** Tab title for any route, before its data is there: never a name here. BookingPage adds the host's once it knows it. */
export function titleFor(pathname: string): string {
  if (PUBLIC_PAGES[pathname]) return PUBLIC_PAGES[pathname].title
  if (pathname === '/demo' || pathname.startsWith('/u/') || pathname.startsWith('/embed/')) return 'Book a time | Avasara'
  if (pathname.startsWith('/b/') || pathname.startsWith('/c/') || pathname.startsWith('/demo/b/')) return 'Your booking | Avasara'
  if (pathname === '/app' || pathname.startsWith('/app/')) return 'Dashboard | Avasara'
  if (pathname.startsWith('/attending')) return 'Your meetings | Avasara'
  if (pathname === '/login') return 'Sign in | Avasara'
  return 'Avasara'
}

/** Keep the tab title, description and canonical address right while moving between pages without a reload. */
export function applySeo(pathname: string, doc: Document = document): void {
  doc.title = titleFor(pathname)
  const info = PUBLIC_PAGES[pathname]
  doc.querySelector('meta[name="description"]')?.setAttribute('content', (info ?? PUBLIC_PAGES['/']).description)
  // The site address comes from the built page, so a preview copy never claims to be the original.
  const link = doc.querySelector<HTMLLinkElement>('link[rel="canonical"]')
  if (!link) return
  link.dataset.site ??= new URL(link.href).origin
  if (info) link.setAttribute('href', link.dataset.site + pathname)
  else link.removeAttribute('href')
}
