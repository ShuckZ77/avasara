# Progress and handoff

## Handoff (rewrite at the end of every session, 5 lines max)
- Last task (15 Dec): clear words ("My link", "Meetings you offer", one meaning for Cancel), private note limit 1,000 with counter, guests can reach the last bookable day, owner-numbers.sql, product audit
- State: 304 unit, 26 + 14 e2e, phone tour green; migrations 0001-0011 applied; tagged v0.9.0
- Next: owner makes one real booking; Branding retry 16 Dec; Calendar video. Then, from plans/product-audit-2026-12-15.md (PM repo): two time ranges a day, changes made inside Google, AI step 1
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
