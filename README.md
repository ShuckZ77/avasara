# Avasara

**Your booking link that lives in your own Google, works on WhatsApp, and lets AI assistants book you.**

*Avasara* (Sanskrit: "the right moment") is a free, open-source alternative to Calendly for coaches, counsellors, advisors, tutors, consultants and creators who sell their time one-to-one.

| Your data in your Google | WhatsApp-first | AI can book you |
| --- | --- | --- |
| Every booking lands in your Google Calendar, and (from P2) a Sheet and Drive folder you own. Leave any time with all your data. | Share your link, times and reminders on WhatsApp in one tap. No Meta approval needed. | Claude, ChatGPT and other assistants can find a time and book you (P6), with the guest confirming by email. |

**Open source, MIT.** Run it free on GitHub Pages + Supabase, or (from P8) with Docker on your own server.

> Status: in development. The guest booking flow works end to end on sample data; real Google sign-in and bookings come next. See `docs/progress.md`.

## Try it
- Live site: https://shuckz77.github.io/avasara/
- Demo booking page: https://shuckz77.github.io/avasara/#/u/priya (sample data; bookings stay in your browser)
- Booking funnel for your own visits: https://shuckz77.github.io/avasara/#/stats
- Self-host: `docs/setup/` (Docker guide arrives in P8)

## What works today
- Landing page with a live demo card, Light / Dark / System theme
- Guest booking flow: meeting type → day → time (Morning / Afternoon / Evening) → details → confirmed, with Google Calendar link and .ics invite
- Times in the guest's own time zone (from the device, changeable), correct across daylight-saving changes
- Slot engine (pure TypeScript, shared by the web app and the future server functions)
- Privacy-first analytics: no cookies, no personal data, honours Do Not Track

## Run it locally
Needs Node 20+ and pnpm (`npm i -g pnpm`).

```bash
pnpm install
pnpm dev     # http://localhost:5173/avasara/
pnpm test    # unit tests (Vitest): web app + booking core
pnpm e2e     # end-to-end tests (Playwright, uses your installed Chrome)
pnpm build   # production build in apps/web/dist
pnpm lint    # oxlint
```

Every push to `main` runs tests, end-to-end tests and the build on GitHub Actions, then deploys to GitHub Pages.

## Project layout
```
apps/web/src/
  pages/            Landing, BookingPage (/u/:handle), Login, Dashboard, Stats, NotFound
  components/
    booking/        DayStrip, SlotPicker, TimeZonePicker
    landing/        DemoCard, ChatMockup
    layout/         SiteHeader, SiteFooter, ThemeToggle
    brand/          Logo, GitHubMark, IndiaFlag
    ui/             shadcn/ui primitives (themed)
  lib/              analytics, format, sample-host, theme, ics, utils
  styles/tokens.css design tokens (light + dark)
supabase/functions/_shared/core/   slot engine, time zones, calendar provider interface (+ tests)
e2e/                Playwright tests
docs/               product, design, module docs; start at docs/README.md
```

## For contributors and AI agents
Start with `AGENTS.md`, then `docs/README.md`.

## License
MIT
