# Progress and handoff

## Handoff (rewrite at the end of every session, 5 lines max)
- Last task: first real Google sign-in + setup on the live project (host `rishish`); booking page now handles load failures (no blank page); demo banner only in local mode; unit tests forced to local mode
- State: 146 unit + 20 e2e green; cloud mode works for hosts end to end; guests see "Online booking for this link opens soon" (AVA-9002)
- Next: 5b server functions (slots, book, manage) via Supabase CLI (owner logs in once); then switch the live site to cloud mode
- Waiting on owner: Supabase CLI login when 5b starts; domain later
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
