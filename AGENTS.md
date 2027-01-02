# AGENTS.md — rules for any AI coding agent working on Avasara

Read this file first, every session. Then read `docs/progress.md` (where we are) and only the task file you were given. Do not read other docs unless the task file links them.

## Product in two lines
Avasara is an open-source (MIT) booking app: hosts sign in with Google, share a link, and guests book a real Google Calendar meeting. Headline: "Your booking link that lives in your own Google, works on WhatsApp, and lets AI assistants book you."

## Stack (showcase phase)
- Front end: React + Vite + TypeScript (strict) + Tailwind + shadcn/ui. Deployed to GitHub Pages (`#` links, HashRouter) and, on trial, Cloudflare Pages (clean links: `VITE_ROUTER=path`, `VITE_BASE=/`). Same code; `src/lib/routing.ts` builds every link.
- Back end: Supabase (Auth with Google, Postgres with row-level security, Edge Functions in Deno: `slots`, `book`, `manage`, `health`). Data store chosen at build time: `VITE_DATA_STORE=supabase` or local (IndexedDB demo).
- Shared core: `supabase/functions/_shared/core/` — pure TypeScript, zero dependencies, explicit `.ts` import extensions, so the web app, Deno functions, tests and the later Node/Docker build can all import it.
- Tests: Vitest (unit, web + core), Playwright (end-to-end, phone + desktop). CI: GitHub Actions runs both before every deploy.

## Folder map
```
apps/web/                     React app: src/pages, src/components/{booking,host,landing,layout,brand,ui}, src/lib, src/styles
apps/web/src/data/            DataStore contract (store.ts) + LocalStore (demo) + SupabaseStore (cloud), rules, errors
apps/web/functions/           Cloudflare Pages Function for /u/*: the host's name in link previews
supabase/migrations/          SQL migrations (docs/database-changes.md) + schema.test.ts (never edit an applied migration)
supabase/functions/<name>/    Edge functions (thin entries): slots, book, manage, track, api, google-calendar, host-actions, health
supabase/functions/_shared/   core/ (slot engine, scheduling, rows, model), booking-api.ts, http.ts, health.ts, db.ts (Deno only)
docs/                         living docs (index: docs/README.md)
docs/tasks/                   one file per build step
e2e/                          Playwright tests (pnpm e2e; installed Chrome)
```

## Commands
- `pnpm install` · `pnpm dev` (web on localhost:5173) · `pnpm test` (Vitest) · `pnpm e2e` (Playwright) · `pnpm build`
- `pnpm tour`: every key screen on iPhone (Safari's engine) and Android, with pictures in `test-results/tour`; run after major changes (first time: `pnpm exec playwright install webkit`)
- `E2E_ROUTER=path pnpm e2e` (clean-link e2e) · `node scripts/check-bundle.mjs` (size budget)
- Functions: deployed by CI on every push to main once the `SUPABASE_ACCESS_TOKEN` secret exists (then a health check). Manual fallback: `npx supabase functions deploy <name> --remote=<ref> --no-verify-jwt --use-api`. Migrations: paste into the SQL editor for now (CI later).

## Hard rules
1. No secrets in the browser or in git. The browser may hold only the Supabase URL and the publishable (anon) key; the build fails on a secret key. Google client secret, service-role key, encryption key and AI keys live in Supabase secrets.
2. Every table has row-level security. Guests never write tables directly; only edge functions (service role) create bookings.
3. Store every time in UTC (`timestamptz`). Convert to a time zone only for display, using the core time helpers.
4. Availability always comes from the slot engine. AI never invents times.
5. Use the design tokens only (`docs/design.md`: Dawn light + Royal dark). No new colours, no emoji icons, no gradients except the logo. Text never below 12 px.
6. No new dependency without asking the human first.
7. Every external API call has a comment linking the official doc page. If unsure how an API behaves, say so and link the doc; never guess.
8. Errors use AVA- codes from `docs/errors.md`; add new codes there in the same change.
9. Logs are JSON with a `requestId`; never log tokens, emails in full, or phone numbers.
10. Analytics: only events and properties listed in `docs/modules/analytics.md`; never names, emails, phones, notes or exact times.

## How to work (token-light)
- One task per session. Reply first with a plan of 5 lines or fewer and wait for "OK".
- Touch only files named in the task, unless you ask.
- Run the tests and paste the output. "Should work" is not done.
- Keep answers short; show diffs, not whole files.

## Definition of done (every task)
- [ ] Task's "Done when" items pass; test output shown.
- [ ] `pnpm test` passes; `pnpm build` passes.
- [ ] Docs updated in the same change: the module doc you touched, `docs/errors.md` if codes changed, `docs/decisions.md` if a decision was made.
- [ ] `docs/progress.md`: tick the task and rewrite the "Handoff" block (5 lines max).
- [ ] One pull request (or one commit) per task, message `day-NN: <what>`.
