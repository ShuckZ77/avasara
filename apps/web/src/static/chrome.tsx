import { Logo } from '@/components/brand/Logo'

/** Build-time stand-ins for the site header and footer (the real ones need a browser). Same header size, so nothing
 *  jumps when the app takes over. */
export function SiteHeader() {
  return (
    <header className="border-b border-line">
      <div className="mx-auto flex h-17 max-w-6xl items-center justify-between gap-3 px-[clamp(16px,4vw,40px)]">
        <a href="/" className="py-1 text-ink no-underline" aria-label="Avasara home"><Logo /></a>
      </div>
    </header>
  )
}

export function SiteFooter() {
  return (
    <footer className="border-t border-line">
      <div className="mx-auto flex max-w-6xl flex-wrap gap-4 px-[clamp(16px,4vw,40px)] py-10 text-sm">
        <a href="/">Avasara home</a>
        <a href="/status">Help and status</a>
        <a href="/developers">Developers</a>
        <a href="/privacy">Privacy Policy</a>
        <a href="/terms">Terms of Use</a>
        <a href="https://github.com/ShuckZ77/avasara">GitHub</a>
      </div>
    </footer>
  )
}
