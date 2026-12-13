# Day 7: polish, end-to-end test, CI, README

**Goal:** it looks finished, and a robot proves booking works on every push.

**Read:** `docs/design.md`, `docs/testing.md`.

**Files:**
- Landing page `/`: headline "Your booking link that lives in your own Google, works on WhatsApp, and lets AI assistants book you.", three columns, "Get your link" button, screenshot.
- Motion and states per `docs/design.md`; keyboard and screen reader pass on the booking page.
- `e2e/booking.spec.ts` (Playwright): open a seeded host's page with `GOOGLE_FAKE=1`, pick a slot, book, see confirmation.
- `.github/workflows/ci.yml`: `pnpm test`, `check-rls.sql`, Playwright (with `--trace off`), on every push.
- `.github/workflows/keepalive.yml`: daily ping so Supabase free tier does not pause.
- `README.md`: GIF or screenshots, "Try it" link, quick start, roadmap, MIT.

**Rules:** no new dependencies except Playwright.

**Tests:** the one e2e test.

**Done when:** CI green on `main`; Lighthouse on the booking page is 90+ for performance and accessibility.

**You check:** run Lighthouse in Chrome DevTools; read the README as a stranger.
