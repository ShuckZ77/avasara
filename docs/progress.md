# Progress and handoff

## Handoff (rewrite at the end of every session, 5 lines max)
- Last task: 5b deployed: slots/book/manage live (CLI, --no-verify-jwt); 0005 applied; full guest journey verified live (API + real page in Chrome); confirmation copy honest in cloud mode
- State: 174 unit + 20 e2e green; cloud mode works end to end for hosts and guests; live GitHub Pages site still the local demo
- Next: switch the live site to cloud mode (repo variables); deploy functions from CI; then Google Calendar (busy times + invites); clean URLs (Cloudflare Pages) decision
- Notes: project region is Tokyo (ap-northeast-1), not Mumbai (~100 ms more for India; new project needed to move); project name should be renamed to avasara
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
