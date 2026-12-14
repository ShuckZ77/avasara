import { Link } from 'react-router-dom'
import { Button } from '@/components/ui/button'
import { SiteFooter } from '@/components/layout/SiteFooter'
import { SiteHeader } from '@/components/layout/SiteHeader'
import { NOT_FOUND_LINES, useFunLine } from '@/lib/fun'

export function NotFound() {
  const line = useFunLine(NOT_FOUND_LINES)
  return (
    <div className="flex min-h-svh flex-col">
      <SiteHeader />
      <main className="mx-auto w-full flex-1 max-w-md px-5 py-20">
        <p className="tabular text-[13px] font-medium text-muted-foreground">404</p>
        <h1 className="mt-2 text-3xl">This page does not exist</h1>
        <p className="mt-2 text-[15px] text-accent-ink">{line}</p>
        <p className="mt-3 text-muted-foreground">Check the link, or go back to the start.</p>
        <Button className="mt-8" asChild>
          <Link to="/" className="text-primary-foreground no-underline">Go home</Link>
        </Button>
      </main>
      <SiteFooter />
    </div>
  )
}
