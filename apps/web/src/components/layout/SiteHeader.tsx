import { Link } from 'react-router-dom'
import { Logo } from '@/components/brand/Logo'
import { ThemeToggle } from '@/components/layout/ThemeToggle'

export function SiteHeader({ children }: { children?: React.ReactNode }) {
  return (
    <header className="border-b border-line">
      <div className="mx-auto flex h-17 max-w-6xl items-center justify-between gap-3 px-[clamp(16px,4vw,40px)]">
        <Link to="/" className="py-1 text-ink no-underline" aria-label="Avasara home">
          <Logo />
        </Link>
        <nav className="flex items-center gap-1.5 sm:gap-3">
          {children}
          <ThemeToggle />
        </nav>
      </div>
    </header>
  )
}
