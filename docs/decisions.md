# Decision log

Append new decisions at the bottom: date, decision, why. Never delete; mark superseded ones.

| Date | Decision | Why |
| --- | --- | --- |
| 2026-12-03 | Name: Avasara | Sanskrit "the right moment"; npm name free; .com taken, use .app/.dev |
| 2026-12-03 | MIT core public; cloud-only extras (billing, multi-tenant admin, abuse controls) private | Stars + a business later |
| 2026-12-03 | Any Google account can sign in | Public product, not team-only |
| 2026-12-03 | Database first (Postgres/SQLite); Google Sheet is a mirror | Sheets API ~300 writes/min per project, no locking |
| 2026-12-03 | SQL with Drizzle-compatible schema; SQLite standalone, Postgres cloud | Relational bookings + overlap guard |
| 2026-12-03 | Brand: Dawn (cream, saffron, rose, ink; Fraunces + Instrument Sans; Devanagari mark) | Warm, distinctive, not AI-generic |
| 2026-12-03 | English + Hindi, i18n-ready | India-first, community translations |
| 2026-12-03 | Payments deferred to v2 | Focus; Stripe is invite-only for new Indian accounts, so Razorpay first later |
| 2026-12-03 | Front end: React + Vite + Tailwind + shadcn/ui | Largest contributor pool, static hosting |
| 2026-12-03 | Email: Calendar invite + host's Gmail send-only; never read inbox | Avoid Google restricted scopes and audits |
| 2026-12-03 | AI in v1: paste-to-propose, ask-to-book, MCP agent booking; bring your own key | Useful on day one, no data needed |
| 2026-12-03 | Showcase first on GitHub Pages + Supabase; Docker, Apps Script, cloud later; nothing dropped | Ship in 1.5 weeks |
| 2026-12-03 | Scopes: calendar.freebusy + calendar.events.owned (MVP); gmail.send P1; drive.file P2 | Narrowest that work |
| 2026-12-04 | Headline: own-Google data + WhatsApp-first + AI can book | All three differentiators |
| 2026-12-04 | Repo docs are the source of truth; Claude Doc is a refreshed copy; local + GitHub + backup | Portable across machines and AI platforms |
| 2026-12-04 | Agents: mix (AGENTS.md + pointer files + handoff in progress.md) | Switch when plan limits hit |
| 2026-12-04 | Debug panel + JSON logs with requestId + AVA- error codes | Fast diagnosis, fewer tokens guessing |
| 2026-12-04 | One short doc per module; one task file per step | Agents load only what they need |
| 2026-12-04 | Lean tests: Vitest core + 1 Playwright booking test in CI | Catch time-zone and double-booking regressions |
| 2026-12-04 | Hallmark (nutlope/hallmark) as optional design auditor and landing-page generator, not for app screens | Anti-AI-look checks; outputs HTML not React |
| 2026-12-04 | Dawn tokens v1.1 after a WCAG contrast check: ink (not white) text on saffron; new saffron-ink for links and focus; line-strong for input borders; darker warning; danger replaces rose for destructive actions | First mockup's white-on-saffron was 2.35:1 and failed; see `docs/design-board.html` |
