# Avasara

**Your booking link that lives in your own Google, works on WhatsApp, and lets AI assistants book you.**

*Avasara* (Sanskrit: "the right moment") is a free, open-source alternative to Calendly for anyone who sells or shares their time one-to-one.

| Your data in your Google | WhatsApp-first | AI can book you |
| --- | --- | --- |
| Bookings land in your Google Calendar and a Google Sheet in your own Drive. Leave any time with all your data. | Share your link and send ready-written reminders on WhatsApp in one tap. | Assistants like Claude and ChatGPT can find a time and book you (planned), with the guest confirming. |

**Open source, MIT.** Runs on free tiers: Cloudflare Pages (clean links) + Supabase; GitHub Pages works too (`#` links).

> Status (Dec 2026): **live.** Hosts sign in with Google, set up a link, and guests book, reschedule and cancel for real. Google Calendar, Meet invites and the bookings sheet work; Google's review of the calendar permission is pending. See `docs/progress.md`.

## Try it
- Live site: https://bookavasara.pages.dev/ (the old https://shuckz77.github.io/avasara/ links forward here)
- Demo booking page (sample data, stays in your browser): https://bookavasara.pages.dev/demo
- Your own link: sign in with Google on the live site (connecting Google Calendar shows a warning until Google finishes its review)

## What works today
- Hosts: Google sign-in, 3-step setup with ready-made meetings, link + QR code + texts to paste, hours and days off, bookings with one-tap reminders, Insights
- Meeting places: Google Meet, phone, WhatsApp call, your own link (Zoom, Teams...), in person
- For websites and developers: embed the booking page on any site, REST API with keys, guide at https://bookavasara.pages.dev/developers
- Google: busy times hidden, events with Meet, invites with your own message and a change/cancel link, a bookings sheet
- Guests: pick a meeting, day and time (Morning / Afternoon / Evening, in their own time zone), book; a private link to reschedule or cancel; Google Calendar link and .ics file
- Server: `slots` / `book` / `manage` functions re-check every booking with the same scheduling code as the app; the database itself refuses overlapping bookings
- Security: row-level security and exact grants per role, tested on real Postgres and attacked from outside; booking limits and a bot check; no secret ever reaches the browser
- Operations: 6-hourly health check that emails the owner on failure
- Privacy-first analytics: no cookies, no personal data, honours Do Not Track

## Run it locally
Needs Node 22+ and pnpm (`npm i -g pnpm`).

```bash
pnpm install
pnpm dev     # http://localhost:5173/avasara/
pnpm test    # unit tests (Vitest): web app + booking core
pnpm e2e     # end-to-end tests (Playwright, uses your installed Chrome)
pnpm build   # production build in apps/web/dist
pnpm lint    # oxlint
```

Every push to `main` runs unit tests, end-to-end tests (both link styles), the size budget and a dependency audit, then deploys to GitHub Pages (and to Cloudflare once its token is set).

## Project layout
```
apps/web/src/
  pages/            Landing, BookingPage (/u/:handle), Demo (/demo), ManageBooking (/b/...), Login, Setup,
                    Dashboard + host/ (Bookings, Meetings, Hours, Insights, Profile), legal/, Stats, NotFound
  components/       booking/, host/, landing/, layout/, brand/, ui/ (shadcn/ui, themed)
  data/             DataStore contract; LocalStore (demo, IndexedDB) and SupabaseStore (cloud)
  lib/              routing (link styles), analytics, theme, ics, format, links
  styles/tokens.css design tokens (light + dark)
supabase/
  migrations/       numbered SQL files + schema tests (real Postgres via PGlite)
  functions/        slots, book, manage, track, google-calendar, host-actions, health; _shared/ (core scheduling, booking API, HTTP, DB)
e2e/                Playwright tests (# links + clean links)
docs/               product, design, module docs; start at docs/README.md
```

## For contributors and AI agents
Start with `AGENTS.md`, then `docs/README.md`.

## License
MIT
