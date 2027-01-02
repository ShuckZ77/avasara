import { SiteFooter } from '@/components/layout/SiteFooter'
import { SiteHeader } from '@/components/layout/SiteHeader'
import { useReplacesStatic } from '@/lib/static-page'

/** Readable long-form page (privacy, terms): narrow column, comfortable line length. */
export function LegalLayout({ title, updated, children }: { title: string; updated: string; children: React.ReactNode }) {
  useReplacesStatic()
  return (
    <div className="flex min-h-svh flex-col">
      <SiteHeader />
      <main className="mx-auto w-full max-w-2xl flex-1 px-[clamp(16px,4vw,32px)] py-10">
        <h1 className="text-4xl">{title}</h1>
        <p className="mt-2 text-[14px] text-muted-foreground">Last updated {updated}</p>
        <div className="legal mt-8 grid gap-4 text-[15.5px] leading-relaxed [&_a]:underline [&_a]:underline-offset-2 [&_h2]:mt-6 [&_h2]:text-2xl [&_li]:ml-5 [&_li]:list-disc [&_ul]:grid [&_ul]:gap-1.5">
          {children}
        </div>
      </main>
      <SiteFooter />
    </div>
  )
}
