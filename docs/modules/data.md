# Data, tables and RLS

Supabase Postgres. Migrations in `supabase/migrations/`, applied with `supabase db push`. From P8, Drizzle ORM keeps one schema for Postgres and SQLite.

## Schema
Migrations, in order: `0001_init.sql` (tables, checks, the `bookings_no_overlap` exclusion constraint, RLS), `0002_explicit_grants.sql` (exact rights per role; new Supabase projects grant nothing by default), `0003_host_actions.sql` (`complete_setup`, `save_hours`, `set_days_off`: multi-row saves as one transaction, SECURITY INVOKER so RLS still applies). Never edit an applied migration; add a new one. Applied to the live project (ref `osltydpcgirnqtygvcxa`) by hand in the SQL editor so far. `supabase/migrations/schema.test.ts` runs all of them in real Postgres (PGlite, developer-only) under both the old and new Supabase default grants.

## Stores (adapters)
Every screen talks to one contract, `DataStore` (`apps/web/src/data/store.ts`); screens never import an adapter.

| Adapter | When | Notes |
| --- | --- | --- |
| `LocalStore` (`data/local-store.ts`) | Now (default) | Whole model in this browser: **IndexedDB via Dexie** (`data/backend.ts`, database `avasara`), with a localStorage JSON fallback where IndexedDB is missing. Tables and columns are identical to the SQL (`data/rows.ts`). Bookings are re-checked and written in one transaction (no double booking across tabs). Guest link tokens stored only as SHA-256 hashes. Seeded with the sample host. See it at `#/db`. |
| `SupabaseStore` (`data/supabase-store.ts`) | `VITE_DATA_STORE=supabase` + URL + publishable key (`data/config.ts`) | Shared database. supabase-js loads on first use (own `supabase-` chunk, 60 KB budget). Google sign-in with PKCE; `lib/auth-redirect.ts` finishes it before the router starts. Host account = one request (embedded joins). Multi-row saves call the 0003 functions. Host reads retry on network loss (supabase-js); errors map to AVA codes (`toAvaError`). **Guests never load supabase-js:** public host via plain fetch to PostgREST, free times / booking / manage link via plain fetch to the server functions; reads retry 3x, a booking is never retried. |
| SQLite (Drizzle) | P8 Docker | One schema for Postgres and SQLite. |

Server functions (`supabase/functions/`, Deno, service role, deployed with `--no-verify-jwt` because guests are anonymous): `slots`, `book`, `manage`. Logic in `_shared/booking-api.ts` (validated input, shared `core/scheduling.ts` re-check, 128-bit link token stored as SHA-256, constant-time compare, overlap -> AVA-3001), HTTP in `_shared/http.ts` (CORS for our sites, POST only, 8 KB, AVA -> HTTP status, JSON logs without personal data), database in `_shared/db.ts`. `0005` gives service_role exactly: read host setup, insert/move/cancel bookings, append analytics.

Health and monitoring: `health` function (public, no data) runs one tiny database read and answers `{ ok, db, ms }`; `.github/workflows/health.yml` calls it, the live site and the `slots` API every 6 hours. A failure emails the repo owner (GitHub), and the read keeps the free project from pausing. Request logs: Supabase dashboard -> Edge Functions -> Logs (JSON lines with requestId, status, code, ms; no personal data; ~1 day retention on Free).

Shared input rules (`data/rules.ts`) and messages (`data/errors.ts`) are used by both adapters, so local and cloud accept exactly the same input.

No two-way sync: bookings need one shared source of truth to prevent double booking. When a host first connects Supabase, a one-time "import my local setup" copies their profile, hours and meeting types.

Host side of the contract: `currentHost`, `signIn` (local: a test host in this browser; Supabase: Google), `signOut`, `isHandleAvailable`, `completeSetup` (link name + hours + first meeting in one step), then editing: `saveProfile` (incl. link-name change), `saveEventType` (create/update/pause), `deleteEventType` (pauses instead if bookings exist), `saveHours`, `setDaysOff`; bookings: `listMyBookings` (own only), `cancelBooking` (status -> cancelled; the time is free again). Guest side (no account): `getGuestBooking`, `guestCancel`, `guestReschedule` with the secret token from the manage link `#/b/<id>/<token>`; only its SHA-256 hash is stored; reschedules are re-checked like new bookings. Link-name rules live in `core/model.ts` (`handleProblem`, reserved words).

Shared types: `core/model.ts` (Profile, EventType, Availability, Booking, PublicHost, AvasaraError).

## How it works

| Table | Holds | Who can read |
|---|---|---|
| `profiles` | Host name, handle (`/u/<handle>`), time zone, avatar | Public: name, handle, avatar. Owner: everything |
| `event_types` | Title, slug, duration, buffers, notice, window, daily cap, location type, active | Public if active. Owner: all |
| `availability` | Weekly hours (weekday, start, end) + date overrides | Owner only. Slots function reads with the service role |
| `bookings` | Host, event type, guest name/email/notes, `start_utc`, `end_utc`, status, `google_event_id`, cancel token | Owner only. Guests act through functions with their cancel token |
| `google_tokens` | Encrypted refresh token per host | Nobody through the API. Service role only |
| `logs` (optional, dev) | requestId, function, code, ms | Owner of the row only |

Row Level Security is **on for every table**. Policies use `auth.uid() = host_id` (or `= id` on profiles).

## What can go wrong

| Risk | Example |
|---|---|
| Missing RLS | New table added without RLS; anyone with the anon key reads all bookings |
| Guest data leak | Public booking page query returns other guests' names |
| Service key in browser | `SUPABASE_SERVICE_ROLE_KEY` put in a `VITE_` variable ships to every visitor |
| Free-tier pause | Supabase free projects pause after a week without activity |
| Storage limit | Free tier is 500 MB; logs grow fast |
| Handle squatting | Someone claims `/u/google` |

## Guard

- Every migration that creates a table also runs `alter table ... enable row level security`. A CI check (`scripts/check-rls.sql`) fails if any public table has RLS off.
- The booking page never reads `bookings`; it calls the `slots` function, which returns times only.
- Only `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` are allowed in the browser; `data/config.ts` refuses `sb_secret_` and service_role keys at startup. Service key only in function secrets. CI reads them from repository variables.
- The CSP `connect-src` allows only the configured Supabase URL (vite.config.ts).
- A GitHub Actions cron pings the project daily during the showcase so it does not pause.
- Delete dev logs older than 7 days; keep logs free of personal data.
- Reserved handles list in `core/handles.ts`.

## How to test

- SQL: with the anon key, `select * from bookings` returns zero rows.
- CI: `check-rls.sql` passes.
- Manual: open the booking page signed out; the network tab shows only slot times, no guest data.
