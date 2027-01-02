# Progress and handoff

## Handoff (rewrite at the end of every session, 5 lines max)
- Version **v0.10.0**, then 2 Jan 2027: audit fixes; P1 (link previews with the name, `/status`, safety fixes, Google in setup, shorter My Home, address, Zoom/Teams); P2 alerts and the New mark; new front page; two guides; download my data and delete my account
- State: unit, e2e, clean-link e2e and phone tour green; migrations 0001-0014 applied, **0015 waits for the owner** (`docs/database-changes.md`). Alerts stay hidden until 0015 is run and `VAPID_KEY` exists (`docs/modules/alerts.md`)
- Next: P3 (two ranges a day, days off from-to, cut-off with "I can't come", events deleted in Google, migration 0016), then own questions. Owner: run 0015, Cloudflare Functions "Fail open", backup secrets, alert key, turn off Supabase's database audit log. Build order in the PM repo, `docs/avasara-plan.html`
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
