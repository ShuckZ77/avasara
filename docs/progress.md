# Progress and handoff

## Handoff (rewrite at the end of every session, 5 lines max)
- Version **v0.10.0**, then 30 Dec: Phase 0.1-0.3 (Avasara calendar for everyone, non-sensitive permissions only); 2 Jan 2027: full audit and its bug fixes (calendar retries, lost answers, clearer errors, privacy text)
- State: unit, e2e, clean-link e2e and phone tour green; migrations 0001-0014 applied; **0015 is built, run it after the release** (`docs/database-changes.md`). **All of P1 (a-d) is built, not released**: P1d added names in link previews, `/status`, problem counting, Google in setup, the shorter My Home, a link per meeting, next free time. Watch the first CI run of the new `release` job and its test address
- Next: owner sets Cloudflare Functions to "Fail open" (`modules/whatsapp.md`), release P1, run 0015, share a link on WhatsApp to see the name; owner adds two backup secrets and picks an outside status check; then PF (front page). Build order in the PM repo, `docs/avasara-plan.html`
- Owner setup done: Calendar, Sheets, Drive APIs; secrets; VITE_GOOGLE_CLIENT_ID; Search Console verified; app In production
- Agent used: Claude Code (Opus 5.6), 2027-01-02

## What is built
- [x] MVP (days 1-8): setup, booking page, real accounts, Google Calendar + Meet, bookings list, tests and CI
- [~] P1 Booking polish: move/cancel links, days off, limits, bot check, one-tap reminders. Missing: automatic reminders, choosing which calendars count as busy
- [~] P2 Your data in Google: bookings sheet. Missing: email copies in Drive
- [~] P3 Share anywhere: QR code, share texts, tagged links. Missing: form questions
- [ ] P4 AI helpers · [~] P5 Open API (embed, REST API, keys and docs built; webhooks and form questions open) · [ ] P6 AI agents (MCP) · [~] P7 Launch polish (guides and SEO done; Hindi, Google review open) · [ ] P8 Docker · [ ] P9 Sheets-only · [ ] P10 Hosted cloud

The files in `tasks/` (days 1-8) are history: they describe the plan of 13 Dec, not today's code.

## Phase review log
| Phase | Date done | Docs reviewed | Notes |
| --- | --- | --- | --- |
