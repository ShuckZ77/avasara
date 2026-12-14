# Progress and handoff

## Handoff (rewrite at the end of every session, 5 lines max)
- Last task (14 Dec): Google sign-in button (no supabase.co hop); Google Calendar + Meet (busy times, events, invites, reschedule/cancel sync incl. host cancel); Google Sheets mirror (15 snake_case columns, Booking ID first, reconnect finds the tagged sheet); Cloudflare main site (bookavasara.pages.dev), GitHub Pages forwards; mobile pass; rotating Marvel x The Boys demo cast + placeholders (swap before launch)
- State: 216 unit + 24/4 e2e green; delight copy in lib/fun.ts (never on real guest pages); migrations 0001-0007 applied; functions deploy from CI; health check every 6 h
- Next (resume): owner's live test (Calendar On, Turn on bookings sheet, test booking -> event + invite + row, cancel); 15 Dec: Branding "I have fixed the issues" -> Proceed (24 h after Search Console); then Calendar verification pack (justification + video script); bot check + rate limit; speed options A/B (roadmap 2c)
- Owner setup done: Sheets + Drive + Calendar APIs enabled, scopes freebusy + events.owned (+ drive.file optional), secrets set, VITE_GOOGLE_CLIENT_ID variable, Search Console verified
- Agent used: Claude Code (Opus 5.5), 2026-12-14

## MVP showcase (days 0–8)
- [ ] Day 0 — accounts and keys (human) — `setup/day-0-accounts.md`
- [x] Day 1 — app shell, Dawn tokens, GitHub Pages deploy — `tasks/day-01.md`
- [ ] Day 2 — database, RLS, Google sign-in, token saved — `tasks/day-02.md`
- [~] Day 3 (done on local mode; Supabase later) — host setup: link, hours, first event type — `tasks/day-03.md`
- [~] Day 4 (core + tests done; `slots` function needs Supabase) — slot engine + tests + `slots` function — `tasks/day-04.md`
- [~] Day 5 (guest page done on sample data; `book` function needs Supabase) — guest booking page + `book` function — `tasks/day-05.md`
- [ ] Day 6 — bookings list, confirmation, WhatsApp share, debug panel — `tasks/day-06.md`
- [ ] Day 7 — polish, e2e test, CI, README — `tasks/day-07.md`
- [ ] Day 8 — fixes, launch post — `tasks/day-08.md`

## Phases (task files are written at the start of each phase from `tasks/phases.md`)
- [ ] P1 Booking polish · [ ] P2 Your data in Google · [ ] P3 Share anywhere · [ ] P4 AI helpers · [ ] P5 Open API
- [ ] P6 AI agents (MCP) · [ ] P7 Launch polish · [ ] P8 Docker · [ ] P9 Sheets-only · [ ] P10 Hosted cloud

## Phase review log
| Phase | Date done | Docs reviewed | Notes |
| --- | --- | --- | --- |
