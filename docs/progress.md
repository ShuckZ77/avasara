# Progress and handoff

## Handoff (rewrite at the end of every session, 5 lines max)
- Last task (15 Dec): "I'm attending" (Bookings tab + `/attending` for people without a link): see, join, move, cancel meetings booked with others; front-page demo says it is a demo
- State: 311 unit, 28 + 14 e2e, phone tour green; migrations 0001-0011 applied; no new SQL; locked version v0.9.0, this is after it
- Next: owner checks "I'm attending" with a real booking (the live query can't be tested without a sign-in), asks Google to re-read the home page, Branding on 16 Dec, Calendar video. Then two time ranges a day and changes made inside Google (PM repo, plans/product-audit-2026-12-15.md)
- Owner setup done: Sheets + Drive + Calendar APIs enabled, scopes freebusy + events.owned (+ drive.file optional), secrets set, VITE_GOOGLE_CLIENT_ID variable, Search Console verified
- Agent used: Claude Code (Opus 5.5), 2026-12-15

## What is built
- [x] MVP (days 1-8): setup, booking page, real accounts, Google Calendar + Meet, bookings list, tests and CI
- [~] P1 Booking polish: move/cancel links, days off, limits, bot check, one-tap reminders. Missing: automatic reminders, choosing which calendars count as busy
- [~] P2 Your data in Google: bookings sheet. Missing: email copies in Drive
- [~] P3 Share anywhere: QR code, share texts, tagged links. Missing: form questions, previews per host
- [ ] P4 AI helpers · [~] P5 Open API (embed, REST API, keys and docs built; webhooks and form questions open) · [ ] P6 AI agents (MCP) · [~] P7 Launch polish (guides and SEO done; Hindi, Google review open) · [ ] P8 Docker · [ ] P9 Sheets-only · [ ] P10 Hosted cloud

The files in `tasks/` (days 1-8) are history: they describe the plan of 13 Dec, not today's code.

## Phase review log
| Phase | Date done | Docs reviewed | Notes |
| --- | --- | --- | --- |
