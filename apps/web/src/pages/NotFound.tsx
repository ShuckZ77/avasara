import { Link } from 'react-router-dom'
import { Button } from '@/components/ui/button'
import { SiteHeader } from '@/components/SiteHeader'

export function NotFound() {
  return (
    <div className="min-h-svh">
      <SiteHeader />
      <main className="mx-auto max-w-md px-5 py-20">
        <p className="tabular text-[13px] font-medium text-muted-foreground">404</p>
        <h1 className="mt-2 text-3xl">This page does not exist</h1>
        <p className="mt-3 text-muted-foreground">Check the link, or go back to the start.</p>
        <Button className="mt-8" asChild>
          <Link to="/" className="text-primary-foreground no-underline">Go home</Link>
        </Button>
      </main>
    </div>
  )
}
