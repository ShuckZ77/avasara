import { useEffect, useState } from 'react'
import { ArrowDown, Bot, CalendarCheck, Clock3, Link2, LogIn, MessageCircle, MousePointerClick, ShieldCheck, Video } from 'lucide-react'
import { Link, useLocation } from 'react-router-dom'
import { Button } from '@/components/ui/button'
import { ComingSoon } from '@/components/landing/ComingSoon'
import { ChatMockup } from '@/components/landing/ChatMockup'
import { DemoCard } from '@/components/landing/DemoCard'
import { SiteFooter } from '@/components/layout/SiteFooter'
import { SiteHeader } from '@/components/layout/SiteHeader'
import { useReveal } from '@/hooks/useReveal'
import { track } from '@/lib/analytics'
import { hasSessionHint } from '@/lib/session-hint'
import { shownLink } from '@/lib/links'

// Two sides of the product, named explicitly (practice: make personas explicit).
const youSteps = [
  { Icon: LogIn, title: 'Sign in with Google', body: 'Avasara only checks when you are busy. Meetings land in your own calendar.' },
  { Icon: Clock3, title: 'Set your hours', body: 'Choose the days and times people can book, and how long each meeting is.' },
  { Icon: Link2, title: 'Share your link', body: 'Paste it in a chat, your Instagram bio or an email signature.' },
]
const theySteps = [
  { Icon: MousePointerClick, title: 'Open your link', body: 'No app and no account. It works on any phone.' },
  { Icon: CalendarCheck, title: 'Pick a free time', body: 'Shown in their own time zone, so nobody does time maths.' },
  { Icon: Video, title: 'Get the invite', body: 'A calendar invite with a Google Meet link arrives by email.' },
]

const features = [
  { Icon: ShieldCheck, title: 'Your data stays yours', body: 'Every booking is saved in your Google Calendar. Leave any time and take everything with you.' },
  { Icon: MessageCircle, title: 'Made for chat apps', body: 'Your link shows a clean preview when you share it, and opens fast on any phone.' },
  { Icon: Bot, title: 'AI assistants can book you', body: 'Soon, people can ask assistants like Claude or ChatGPT to find a free time on your page and book it.', soon: true },
]

const useCases = ['client calls', 'tuition', 'interviews', 'consultations', 'catch-ups']

const wrap = 'mx-auto max-w-6xl px-[clamp(16px,4vw,40px)]'

function StepList({ who, tag, steps }: { who: string; tag: string; steps: typeof youSteps }) {
  return (
    <div>
      <p className="mb-4 flex items-baseline gap-2">
        <span className="font-heading text-2xl text-accent-ink">{who}</span>
        <span className="text-[13px] text-gold-ink">{tag}</span>
      </p>
      <ol className="grid gap-3">
        {steps.map(({ Icon, title, body }, i) => (
          <li key={title} className="reveal lift flex gap-3 rounded-2xl border border-line bg-surface p-4" style={{ transitionDelay: `${i * 80}ms` }}>
            <span className="grid size-9 shrink-0 place-items-center rounded-full bg-action-tint">
              <Icon className="size-[18px] text-accent-ink" strokeWidth={1.5} aria-hidden="true" />
            </span>
            <div>
              <h3 className="font-sans text-[15.5px] font-semibold">{title}</h3>
              <p className="mt-0.5 text-[14px] leading-relaxed text-muted-foreground">{body}</p>
            </div>
          </li>
        ))}
      </ol>
    </div>
  )
}

export function Landing() {
  useReveal()
  const location = useLocation()

  // Footer "How it works" link: scroll to the section after navigating here.
  useEffect(() => {
    const target = (location.state as { scrollTo?: string } | null)?.scrollTo
    if (target) document.getElementById(target)?.scrollIntoView({ behavior: 'smooth' })
  }, [location.key, location.state])

  const [signedIn] = useState(hasSessionHint)
  const heroLink = shownLink('yourname')
  return (
    <div className="min-h-svh">
      <SiteHeader>
        <Link to="/" state={{ scrollTo: 'how' }} onClick={() => track('cta_clicked', { cta: 'how_it_works' })} className="hidden px-2 text-[15px] text-ink no-underline hover:text-accent-ink md:inline">
          How it works
        </Link>
        <Button variant="ghost" asChild>
          {signedIn
            ? <Link to="/app" className="text-ink no-underline">Dashboard</Link>
            : <Link to="/login" className="text-ink no-underline">Sign in</Link>}
        </Button>
      </SiteHeader>

      <main>
        {/* Hero */}
        <div className={`${wrap} grid items-center gap-[clamp(28px,5vw,64px)] pt-[clamp(36px,7vw,96px)] pb-[clamp(40px,6vw,80px)] md:grid-cols-[1.1fr_1fr]`}>
          <section>
            <p className="enter text-[12.5px] font-semibold tracking-[0.14em] text-gold-ink uppercase">One link. No back-and-forth.</p>
            <h1 className="enter text-display mt-3.5 mb-5 text-ink [animation-delay:80ms]">
              Your booking link that lives in <span className="text-accent-ink">your own Google.</span>
            </h1>
            <p className="enter text-lede mb-5 max-w-[30em] text-muted-foreground [animation-delay:160ms]">
              Share one link. People pick a time you are free, and the meeting appears in your Google Calendar.
            </p>
            <p className="enter mb-7 inline-flex max-w-full items-center gap-2 rounded-full border-2 border-gold bg-surface py-1.5 pr-4 pl-1.5 [animation-delay:200ms]">
              <span className="rounded-full bg-action-tint px-2.5 py-0.5 text-[12px] font-semibold text-accent-ink">Your link</span>
              <span className="truncate text-[15px] font-medium">{heroLink.prefix}<span className="text-accent-ink">{heroLink.name}</span></span>
            </p>
            <div className="enter flex flex-wrap gap-3 [animation-delay:240ms]">
              <Button variant="action" size="lg" asChild>
                <Link to="/login" onClick={() => track('cta_clicked', { cta: 'get_link' })} className="text-on-action no-underline">Get your free link</Link>
              </Button>
              <Button variant="outline" size="lg" asChild>
                <Link to="/demo" onClick={() => track('cta_clicked', { cta: 'see_booking_page' })} className="text-ink no-underline">See a booking page</Link>
              </Button>
            </div>
            <p className="enter mt-5 text-[14px] text-muted-foreground [animation-delay:280ms]">
              Use it for {useCases.slice(0, -1).join(', ')} and {useCases.at(-1)}.
            </p>
          </section>

          <div className="enter [animation-delay:120ms]">
            <p className="mb-2.5 flex items-center gap-1.5 text-[13px] font-medium text-gold-ink">
              <ArrowDown className="size-4" strokeWidth={1.5} aria-hidden="true" />
              What people see when they open your link. Try it.
            </p>
            <DemoCard />
          </div>
        </div>

        {/* How it works: both sides */}
        <section id="how" className="scroll-mt-4 border-t border-line py-[clamp(48px,7vw,88px)]">
          <div className={wrap}>
            <h2 className="reveal text-section max-w-[18em]">How it works</h2>
            <p className="reveal text-lede mt-3 mb-10 max-w-[34em] text-muted-foreground">
              You set it up once. After that, people book themselves.
            </p>
            <div className="grid items-start gap-8 lg:grid-cols-[1fr_auto_1fr]">
              <StepList who="You" tag="set up once · 2 minutes" steps={youSteps} />
              <div className="reveal self-center"><ChatMockup /></div>
              <StepList who="They" tag="book in seconds" steps={theySteps} />
            </div>
            <div className="reveal mt-8 flex flex-wrap items-center gap-3 rounded-2xl border border-gold bg-surface p-5">
              <span className="font-heading text-2xl text-accent-ink">Both</span>
              <p className="text-[15px]">
                get the meeting in their calendar, with a Google Meet link and a reminder. No messages back and forth.
              </p>
            </div>
          </div>
        </section>

        {/* Why */}
        <section className="border-t border-line py-[clamp(48px,7vw,88px)]">
          <div className={wrap}>
            <h2 className="reveal text-section mb-8 max-w-[18em]">Works with the tools you already use.</h2>
            <div className="grid gap-4 md:grid-cols-3">
              {features.map(({ Icon, title, body, soon }, i) => (
                <article key={title} className="reveal lift rounded-2xl border border-line bg-surface p-6" style={{ transitionDelay: `${i * 80}ms` }}>
                  <div className="mb-4 h-[3px] w-10 rounded-full bg-gold" />
                  <div className="mb-3 flex items-center justify-between gap-3">
                    <Icon className="size-6 text-accent-ink" strokeWidth={1.5} aria-hidden="true" />
                    {soon && <ComingSoon />}
                  </div>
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
