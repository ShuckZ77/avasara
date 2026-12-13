import { Link } from 'react-router-dom'
import { GitHubMark } from '@/components/GitHubMark'
import { IndiaFlag } from '@/components/IndiaFlag'
import { Logo } from '@/components/Logo'

const REPO = 'https://github.com/ShuckZ77/avasara'

export function SiteFooter() {
  const linkCls = 'text-muted-foreground no-underline transition-colors hover:text-accent-ink'
  return (
    <footer className="border-t border-line">
      <div className="mx-auto grid max-w-6xl gap-8 px-[clamp(16px,4vw,40px)] pt-10 pb-12 text-sm sm:grid-cols-[1.4fr_1fr_1fr]">
        <div>
          <Link to="/" className="text-ink no-underline" aria-label="Avasara home">
            <Logo />
          </Link>
          <p className="mt-3 max-w-[24em] text-muted-foreground">
            A simple booking link for coaches, tutors and consultants.
          </p>
        </div>
        <div>
          <h2 className="mb-3 font-sans text-[13px] font-semibold tracking-[0.1em] text-ink uppercase">Product</h2>
          <ul className="grid gap-2">
            <li><Link to="/" state={{ scrollTo: 'how' }} className={linkCls}>How it works</Link></li>
            <li><Link to="/u/priya" className={linkCls}>Booking page demo</Link></li>
            <li><Link to="/login" className={linkCls}>Sign in</Link></li>
          </ul>
        </div>
        <div>
          <h2 className="mb-3 font-sans text-[13px] font-semibold tracking-[0.1em] text-ink uppercase">Resources</h2>
          <ul className="grid gap-2">
            <li><a href={`${REPO}/tree/main/docs`} className={linkCls}>Docs</a></li>
            <li><a href={`${REPO}/blob/main/LICENSE`} className={linkCls}>MIT License</a></li>
          </ul>
        </div>
        <div className="flex flex-wrap justify-between gap-2 border-t border-line pt-5 text-muted-foreground sm:col-span-3">
          <span>
            © 2026 Avasara · Built by{' '}
            <a href="https://github.com/ShuckZ77" className="font-medium text-accent-ink no-underline hover:underline">Rishish S</a>
          </span>
          <span className="flex items-center gap-4">
            <span className="inline-flex items-center gap-2">Made in India <IndiaFlag /></span>
            <a href={REPO} className="inline-flex items-center gap-1.5 font-medium text-ink no-underline transition-colors hover:text-accent-ink">
              <GitHubMark className="size-4" />
              Open source on GitHub
            </a>
          </span>
        </div>
      </div>
    </footer>
  )
}
