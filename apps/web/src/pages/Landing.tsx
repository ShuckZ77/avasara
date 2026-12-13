import { useEffect } from 'react'
import { CalendarCheck, Link2, MessageCircle, Bot, ShieldCheck, Clock } from 'lucide-react'
import { Link, useLocation } from 'react-router-dom'
import { Button } from '@/components/ui/button'
import { DemoCard } from '@/components/DemoCard'
import { SiteFooter } from '@/components/SiteFooter'
import { SiteHeader } from '@/components/SiteHeader'
import { useReveal } from '@/hooks/useReveal'

const steps = [
  { n: 1, Icon: CalendarCheck, title: 'Sign in with Google', body: 'Avasara only checks when you are busy. Your meetings stay in your own Google Calendar.' },
  { n: 2, Icon: Link2, title: 'Share your link', body: 'Send it on WhatsApp, Instagram or email. Guests need no app and no account.' },
  { n: 3, Icon: Clock, title: 'Guests pick a time', body: 'They see your free times in their own time zone and get a Google Meet invite.' },
]

const features = [
  { Icon: ShieldCheck, title: 'Your data stays yours', body: 'Every booking is saved in your Google Calendar. Leave any time and take everything with you.' },
  { Icon: MessageCircle, title: 'Made for WhatsApp', body: 'Share your link, available times and reminders on WhatsApp in one tap.' },
  { Icon: Bot, title: 'AI assistants can book you', body: 'Claude, ChatGPT and others can find a time for a guest. The guest confirms by email.' },
]

const wrap = 'mx-auto max-w-6xl px-[clamp(16px,4vw,40px)]'

export function Landing() {
  useReveal()
  const location = useLocation()

  // Footer "How it works" link: scroll to the section after navigating here.
  useEffect(() => {
    const target = (location.state as { scrollTo?: string } | null)?.scrollTo
    if (target) document.getElementById(target)?.scrollIntoView({ behavior: 'smooth' })
  }, [location.key, location.state])

  return (
    <div className="min-h-svh">
      <SiteHeader>
        <a href="#how" onClick={(e) => { e.preventDefault(); document.getElementById('how')?.scrollIntoView({ behavior: 'smooth' }) }} className="hidden px-2 text-[15px] text-ink no-underline hover:text-accent-ink md:inline">
          How it works
        </a>
        <Button variant="ghost" asChild>
          <Link to="/login" className="text-ink no-underline">Sign in</Link>
        </Button>
      </SiteHeader>

      <main>
        {/* Hero */}
        <div className={`${wrap} grid items-center gap-[clamp(28px,5vw,64px)] pt-[clamp(40px,8vw,104px)] pb-[clamp(40px,6vw,80px)] md:grid-cols-[1.15fr_1fr]`}>
          <section>
            <p className="enter text-[12.5px] font-semibold tracking-[0.14em] text-gold-ink uppercase">
              For coaches, tutors and consultants
            </p>
            <h1 className="enter text-display mt-3.5 mb-5 text-ink [animation-delay:80ms]">
              Your booking link that lives in <span className="text-accent-ink">your own Google.</span>
            </h1>
            <p className="enter text-lede mb-7 max-w-[30em] text-muted-foreground [animation-delay:160ms]">
              Share one link on WhatsApp. Guests pick a free time, and the meeting appears in your
              Google Calendar. No back-and-forth messages.
            </p>
            <div className="enter flex flex-wrap gap-3 [animation-delay:220ms]">
              <Button variant="action" size="lg" asChild>
                <Link to="/login" className="text-on-action no-underline">Get your free link</Link>
              </Button>
              <Button variant="outline" size="lg" asChild>
                <Link to="/u/priya" className="text-ink no-underline">See a booking page</Link>
              </Button>
            </div>
          </section>
          <DemoCard className="enter [animation-delay:120ms]" />
        </div>

        {/* How it works */}
        <section id="how" className="scroll-mt-4 border-t border-line py-[clamp(48px,7vw,88px)]">
          <div className={wrap}>
            <h2 className="reveal text-section mb-8 max-w-[18em]">Three steps. No back-and-forth.</h2>
            <ol className="grid gap-4 md:grid-cols-3">
              {steps.map(({ n, Icon, title, body }, i) => (
                <li key={n} className="reveal lift rounded-2xl border border-line bg-surface p-6" style={{ transitionDelay: `${i * 80}ms` }}>
                  <div className="flex items-center justify-between">
                    <span className="font-heading text-4xl text-accent-ink">{n}</span>
                    <Icon className="size-6 text-gold-ink" strokeWidth={1.5} aria-hidden="true" />
                  </div>
                  <h3 className="mt-3 mb-1.5 text-[21px]">{title}</h3>
                  <p className="leading-relaxed text-muted-foreground">{body}</p>
                </li>
              ))}
            </ol>
          </div>
        </section>

        {/* Why */}
        <section className="border-t border-line py-[clamp(48px,7vw,88px)]">
          <div className={wrap}>
            <h2 className="reveal text-section mb-8 max-w-[18em]">Built for people who sell their time.</h2>
            <div className="grid gap-4 md:grid-cols-3">
              {features.map(({ Icon, title, body }, i) => (
                <article key={title} className="reveal lift rounded-2xl border border-line bg-surface p-6" style={{ transitionDelay: `${i * 80}ms` }}>
                  <div className="mb-4 h-[3px] w-10 rounded-full bg-gold" />
                  <Icon className="mb-3 size-6 text-accent-ink" strokeWidth={1.5} aria-hidden="true" />
                  <h3 className="mb-1.5 text-[21px]">{title}</h3>
                  <p className="leading-relaxed text-muted-foreground">{body}</p>
                </article>
              ))}
            </div>
          </div>
        </section>
      </main>

      <SiteFooter />
    </div>
  )
}
