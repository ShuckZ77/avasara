import { useEffect } from 'react'
import { Link } from 'react-router-dom'
import { Button } from '@/components/ui/button'
import { SiteFooter } from '@/components/layout/SiteFooter'
import { SiteHeader } from '@/components/layout/SiteHeader'
import { NOT_FOUND_LINES, useFunLine } from '@/lib/fun'

export function NotFound() {
  const line = useFunLine(NOT_FOUND_LINES)
  // The server answers 200 for every address (one-page app), so tell search engines this one isn't a real page.
  // https://developers.google.com/search/docs/crawling-indexing/javascript/javascript-seo-basics#use-meta-robots-tags-carefully
  useEffect(() => {
    const tag = Object.assign(document.createElement('meta'), { name: 'robots', content: 'noindex' })
    document.head.append(tag)
    return () => tag.remove()
  }, [])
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
