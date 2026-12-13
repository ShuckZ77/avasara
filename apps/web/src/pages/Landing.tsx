import { Link } from 'react-router-dom'
import { Button } from '@/components/ui/button'
import { SiteHeader } from '@/components/SiteHeader'

const sampleTimes = ['10:00', '10:30', '11:00', '14:00', '15:30', '16:00']

export function Landing() {
  return (
    <div className="min-h-svh">
      <SiteHeader>
        <Button variant="ghost" asChild>
          <Link to="/login" className="text-ink no-underline">Sign in</Link>
        </Button>
      </SiteHeader>

      <main className="mx-auto grid max-w-5xl gap-12 px-5 py-14 md:grid-cols-[1.1fr_1fr] md:items-center md:py-24">
        <section>
          <p className="mb-4 text-[13px] font-medium tracking-wide text-muted-foreground uppercase">
            Open source · MIT
          </p>
          <h1 className="text-4xl leading-[1.1] text-ink md:text-5xl">
            Your booking link that lives in your own Google.
          </h1>
          <p className="mt-5 max-w-md text-base text-muted-foreground">
            Share one link on WhatsApp. Guests pick a time and it lands in your Google Calendar.
            AI assistants can book you too.
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Button variant="action" size="lg" asChild>
              <Link to="/login" className="text-on-saffron no-underline">Get your link</Link>
            </Button>
            <Button variant="outline" size="lg" asChild>
              <Link to="/u/priya" className="text-ink no-underline">See a booking page</Link>
            </Button>
          </div>
        </section>

        {/* Preview of the guest page, built from Dawn tokens. Replaced by a real screenshot on Day 7. */}
        <section aria-label="Booking page preview" className="rounded-2xl border border-line bg-surface p-5">
          <div className="flex items-center gap-3">
            <span className="grid size-10 place-items-center rounded-full bg-saffron-tint text-sm font-semibold">PS</span>
            <div>
              <p className="text-sm font-semibold">Priya Sharma</p>
              <p className="text-[13px] text-muted-foreground">30-min intro call</p>
            </div>
          </div>
          <p className="mt-5 text-[13px] font-medium text-muted-foreground">Pick a time · Tue 15 Dec</p>
          <div className="mt-2 grid grid-cols-3 gap-2">
            {sampleTimes.map((t, i) => (
              <span
                key={t}
                className={
                  i === 2
                    ? 'tabular rounded-[10px] border-2 border-ink bg-saffron py-2 text-center text-sm font-semibold text-on-saffron'
                    : 'tabular rounded-[10px] border border-line-strong py-2 text-center text-sm'
                }
              >
                {t}
              </span>
            ))}
          </div>
          <p className="mt-4 text-[13px] text-muted-foreground">Times shown in Asia/Kolkata</p>
        </section>
      </main>
    </div>
  )
}
