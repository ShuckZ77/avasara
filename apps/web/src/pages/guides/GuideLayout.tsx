import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { SiteFooter } from '@/components/layout/SiteFooter'
import { SiteHeader } from '@/components/layout/SiteHeader'
import { Button } from '@/components/ui/button'
import { track } from '@/lib/analytics'
import { useReplacesStatic } from '@/lib/static-page'

const RELATED = [
  ['/guides/calendly-alternative', 'Calendly alternatives compared'],
  ['/guides/whatsapp-booking-link', 'WhatsApp appointment booking'],
  ['/guides/tutors-and-coaches', 'For tutors and coaches'],
  ['/guides/doctors-and-clinics', 'For doctors and clinics'],
  ['/guides/appointment-messages', 'Appointment messages to copy'],
  ['/guides/google-calendar-booking-page', 'Google Calendar’s free booking page'],
] as const

/** One guide: a clear answer first, then details. Plain words; every claim must match what the app does today. */
export function GuideLayout({ path, title, answer, children }: { path: string; title: string; answer: string; children: ReactNode }) {
  useReplacesStatic()
  return (
    <div className="flex min-h-svh flex-col">
      <SiteHeader />
      <main className="mx-auto w-full max-w-3xl flex-1 px-[clamp(16px,4vw,32px)] py-10">
        <h1 className="text-[clamp(30px,6vw,44px)] leading-tight">{title}</h1>
        <p className="mt-4 text-lede text-muted-foreground">{answer}</p>
        <Actions />
        <div className="mt-10 grid gap-4 text-[16px] leading-relaxed [&_a]:underline [&_a]:underline-offset-2 [&_blockquote]:rounded-2xl [&_blockquote]:border [&_blockquote]:border-line [&_blockquote]:bg-surface [&_blockquote]:p-4 [&_h2]:mt-7 [&_h2]:text-2xl [&_li]:ml-5 [&_ol]:grid [&_ol]:list-decimal [&_ol]:gap-2 [&_ul]:grid [&_ul]:list-disc [&_ul]:gap-2">
          {children}
        </div>
        <div className="mt-12 rounded-2xl border border-gold bg-surface p-6">
          <p className="font-heading text-2xl">Try it before you sign up</p>
          <p className="mt-1 text-muted-foreground">The demo is a working booking page with sample data.</p>
          <Actions />
        </div>
        <nav aria-label="More guides" className="mt-10">
          <p className="text-[14px] font-semibold">More guides</p>
          <ul className="mt-3 grid gap-3">
            {RELATED.filter(([to]) => to !== path).map(([to, label]) => <li key={to}><Link to={to} className="tap">{label}</Link></li>)}
          </ul>
        </nav>
      </main>
      <SiteFooter />
    </div>
  )
}

function Actions() {
  return (
    <div className="mt-5 flex flex-wrap gap-3">
      <Button variant="action" size="lg" asChild>
        <Link to="/login" onClick={() => track('cta_clicked', { cta: 'get_link' })} className="text-on-action no-underline">Get your free link</Link>
      </Button>
      <Button variant="outline" size="lg" asChild>
        <Link to="/demo" onClick={() => track('cta_clicked', { cta: 'see_booking_page' })} className="text-ink no-underline">See a booking page</Link>
      </Button>
    </div>
  )
}
