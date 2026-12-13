import { Link } from 'react-router-dom'
import { Logo } from '@/components/Logo'

export function SiteHeader({ children }: { children?: React.ReactNode }) {
  return (
    <header className="border-b border-line">
      <div className="mx-auto flex h-16 max-w-5xl items-center justify-between px-5">
        <Link to="/" className="text-ink no-underline" aria-label="Avasara home">
          <Logo />
        </Link>
        <nav className="flex items-center gap-2">{children}</nav>
      </div>
    </header>
  )
}
