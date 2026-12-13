# Progress and handoff

## Handoff (rewrite at the end of every session, 5 lines max)
- Last task: guest Manage link, host Bookings, Privacy/Terms, security hardening (DB rules + CSP + CI), Dexie local DB with SQL-identical tables
- State: full host + guest loop works in local mode (IndexedDB); 107 unit + 20 e2e tests green; live on GitHub Pages
- Next: tracked links (?src=) + host Insights (local); then Supabase adapter + email sign-in, Google sign-in + Calendar connector
- Waiting on owner: create private repo ShuckZ77/avasara-pm (PM workspace is committed locally in f:/Shipment/Avsara); create the Supabase project and share the Project URL; domain later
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
