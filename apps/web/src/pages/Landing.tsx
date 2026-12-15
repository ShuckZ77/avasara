import { useEffect, useState } from 'react'
import { ArrowDown, Bot, CalendarCheck, Clock3, Code, Link2, LogIn, Mail, MousePointerClick, NotebookPen, QrCode, ShieldCheck, Video } from 'lucide-react'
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

// Voice: plain and polite first, then one dry smile per section, never a joke that hides what we do. Every claim must be
// true today, or carry the "Coming soon" label.

// Two sides of the product, named explicitly (practice: make personas explicit).
const youSteps = [
  { Icon: LogIn, title: 'Sign in with Google', body: 'Connect your calendar, and we see when you are busy. Never why.' },
  { Icon: Clock3, title: 'Set your hours', body: 'Choose your days, your times and the length of each meeting. Sundays can stay yours.' },
  { Icon: Link2, title: 'Share it anywhere', body: 'One link for your messages, profile, website and email signature. And a QR code for your desk or door.' },
]
const theySteps = [
  { Icon: MousePointerClick, title: 'Open your link', body: 'No app, no account, no password to forget.' },
  { Icon: CalendarCheck, title: 'Choose a time', body: 'Shown in their own time zone, so nobody does arithmetic at midnight.' },
  { Icon: Mail, title: 'Get the details', body: 'The invite arrives by email. If plans change, they can move it themselves.' },
]

const features = [
  { Icon: ShieldCheck, title: 'Your bookings stay yours', body: 'They go to your own Google Calendar once you connect it, with a live copy in your own Google Sheet if you like. Leave whenever you wish; those stay with you.' },
  { Icon: QrCode, title: 'A QR code for the real world', body: 'Print it for your reception, classroom or visiting card. One scan opens your free times.' },
  { Icon: Video, title: 'Meet your way', body: 'Google Meet, Zoom, Teams, a phone or WhatsApp call. Or two chairs and a table.' },
  { Icon: Code, title: 'At home on your website', body: 'Two lines of code put your booking page on any site. Developers get an API, with documentation they may even enjoy.' },
  { Icon: NotebookPen, title: 'Remember everyone', body: 'Keep a private note on any booking. When the same person returns, it is waiting for you.' },
  { Icon: Bot, title: 'AI assistants can book you', body: 'Soon, people can ask Claude or ChatGPT to find a time with you. Your calendar keeps the last word.', soon: true },
]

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
              Share one link. People choose a time you are free, and it lands in your Google Calendar. “Does Tuesday work for you?” can finally retire.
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
              For client calls, tuition, consultations, interviews, and the catch-up you keep postponing.
            </p>
          </section>

          <div className="enter [animation-delay:120ms]">
            <p className="mb-2.5 flex items-center gap-1.5 text-[13px] font-medium text-gold-ink">
              <ArrowDown className="size-4" strokeWidth={1.5} aria-hidden="true" />
              What people see when they open your link. Try it, it’s only a demo.
            </p>
            <DemoCard />
          </div>
        </div>

        {/* How it works: both sides */}
        <section id="how" className="scroll-mt-4 border-t border-line py-[clamp(48px,7vw,88px)]">
          <div className={wrap}>
            <h2 className="reveal text-section max-w-[18em]">Set it up once. Then let it work.</h2>
            <p className="reveal text-lede mt-3 mb-10 max-w-[34em] text-muted-foreground">
              A couple of minutes from you. After that, your calendar does the talking.
            </p>
            <div className="grid items-start gap-8 lg:grid-cols-[1fr_auto_1fr]">
              <StepList who="You" tag="set up once · 2 minutes" steps={youSteps} />
              <div className="reveal self-center"><ChatMockup /></div>
              <StepList who="They" tag="book in seconds" steps={theySteps} />
            </div>
            <div className="reveal mt-8 flex flex-wrap items-center gap-3 rounded-2xl border border-gold bg-surface p-5">
              <span className="font-heading text-2xl text-accent-ink">Together</span>
              <p className="text-[15px]">
                Two people, the same place, the same time. Rarer than it sounds.
              </p>
            </div>
          </div>
        </section>

        {/* Why */}
        <section className="border-t border-line py-[clamp(48px,7vw,88px)]">
          <div className={wrap}>
            <h2 className="reveal text-section mb-8 max-w-[18em]">Small details, quietly handled.</h2>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {features.map(({ Icon, title, body, soon }, i) => (
                <article key={title} className="reveal lift rounded-2xl border border-line bg-surface p-6" style={{ transitionDelay: `${(i % 3) * 80}ms` }}>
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

        {/* Signature: what the name means, and the invitation. */}
        <section className="border-t border-line py-[clamp(56px,8vw,104px)]">
          <div className={`${wrap} text-center`}>
            <p lang="sa" className="reveal font-heading text-[clamp(22px,3vw,30px)] text-gold-ink">अवसर</p>
            <h2 className="reveal text-section mx-auto mt-2 max-w-[20em]">Avasara is Sanskrit for the right moment.</h2>
            <p className="reveal text-lede mt-3 text-muted-foreground">This seems like one.</p>
            <div className="reveal mt-7 flex justify-center">
              <Button variant="action" size="lg" asChild>
                <Link to="/login" onClick={() => track('cta_clicked', { cta: 'get_link' })} className="text-on-action no-underline">Get your free link</Link>
              </Button>
            </div>
            <p className="reveal mt-4 text-[14px] text-muted-foreground">Free and open source. No ads.</p>
          </div>
        </section>
      </main>

      <SiteFooter />
    </div>
  )
}
