import { Link } from 'react-router-dom'
import { GitHubMark } from '@/components/brand/GitHubMark'
import { IndiaFlag } from '@/components/brand/IndiaFlag'
import { Logo } from '@/components/brand/Logo'
import { hasSessionHint } from '@/lib/session-hint'

const REPO = 'https://github.com/ShuckZ77/Avasara'

export function SiteFooter() {
  const linkCls = 'text-muted-foreground no-underline transition-colors hover:text-accent-ink'
  return (
    <footer className="border-t border-line">
      <div className="mx-auto grid max-w-6xl gap-8 px-[clamp(16px,4vw,40px)] pt-10 pb-12 text-sm sm:grid-cols-2 lg:grid-cols-[1.4fr_1fr_1fr_1fr]">
        <div>
          <Link to="/" className="text-ink no-underline" aria-label="Avasara home">
            <Logo />
          </Link>
          <p className="mt-3 max-w-[24em] text-muted-foreground">
            The simple way to let people book time with you.
          </p>
        </div>
        <div>
          <h2 className="mb-3 font-sans text-[13px] font-semibold tracking-[0.1em] text-ink uppercase">Product</h2>
          <ul className="grid gap-2">
            <li><Link to="/" state={{ scrollTo: 'how' }} className={linkCls}>How it works</Link></li>
            <li><Link to="/demo" className={linkCls}>Booking page demo</Link></li>
            <li>{hasSessionHint() ? <Link to="/app" className={linkCls}>Dashboard</Link> : <Link to="/login" className={linkCls}>Sign in</Link>}</li>
          </ul>
        </div>
        <div>
          <h2 className="mb-3 font-sans text-[13px] font-semibold tracking-[0.1em] text-ink uppercase">Guides</h2>
          <ul className="grid gap-2">
            <li><Link to="/guides/calendly-alternative" className={linkCls}>Calendly alternative</Link></li>
            <li><Link to="/guides/whatsapp-booking-link" className={linkCls}>WhatsApp booking link</Link></li>
            <li><Link to="/guides/tutors-and-coaches" className={linkCls}>Tutors and coaches</Link></li>
            <li><Link to="/guides/doctors-and-clinics" className={linkCls}>Doctors and clinics</Link></li>
            <li><Link to="/guides/appointment-messages" className={linkCls}>Appointment messages</Link></li>
            <li><Link to="/guides/google-calendar-booking-page" className={linkCls}>Google’s booking page</Link></li>
          </ul>
        </div>
        <div>
          <h2 className="mb-3 font-sans text-[13px] font-semibold tracking-[0.1em] text-ink uppercase">Resources</h2>
          <ul className="grid gap-2">
            <li><Link to="/status" className={linkCls}>Help and status</Link></li>
            <li><Link to="/developers" className={linkCls}>Developers</Link></li>
            <li><a href={`${REPO}/tree/main/docs`} className={linkCls}>Docs</a></li>
            <li><Link to="/privacy" className={linkCls}>Privacy</Link></li>
            <li><Link to="/terms" className={linkCls}>Terms</Link></li>
            <li><a href={`${REPO}/blob/main/LICENSE`} className={linkCls}>MIT License</a></li>
          </ul>
        </div>
        <div className="flex flex-wrap justify-between gap-2 border-t border-line pt-5 text-muted-foreground sm:col-span-2 lg:col-span-4">
          <span>
            © {__BUILD_YEAR__} Avasara · Built by{' '}
            <a href="https://github.com/ShuckZ77" className="tap font-medium text-accent-ink no-underline hover:underline">Rishish S</a>
          </span>
          <span className="flex items-center gap-4">
            <IndiaFlag />
            <a href={REPO} aria-label="Avasara on GitHub" title="Avasara on GitHub" className="grid size-8 pointer-coarse:size-11 place-items-center rounded-full text-ink transition-colors hover:text-accent-ink">
              <GitHubMark className="size-5" />
            </a>
          </span>
        </div>
      </div>
    </footer>
  )
}
