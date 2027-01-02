# Architecture

## Today
```
Guest phone / host browser
        |
React app on Cloudflare Pages (static; holds only public keys). GitHub Pages forwards old links.
        |                                   \
Server functions (Supabase, Deno, Tokyo)     Supabase Auth (Google sign-in) + Postgres with row-level security
  guests: slots, book, manage, track           hosts read and edit their own rows directly
  hosts:  google-calendar, host-actions
  health
        |
Google Calendar + Sheets (only the functions hold the host's Google access)
```

## Identity, connectors and setup (decided 13 Dec 2026)
- **Identity (who you are):** Google or a one-time email link at launch (Supabase Auth); Microsoft with the Outlook/Teams phase. No passwords, no GitHub login for hosts.
- **Connectors (what Avasara may use for you):** calendar (Google / Microsoft / none), video (Meet / Teams / Zoom / phone), notifications (email / WhatsApp), Google Sheet mirror, analytics sink. Shown and managed on the host's **Integrations** page; independent of the login method (log in by email, connect Google Calendar later).
- **Host setup:** per person, in the app (link, hours, first meeting, then Google Calendar).
- **Instance setup:** once per installation by the operator. Hosted: secrets live in server settings, never in pages. Self-hosted (P8): the first account becomes **admin** and gets an admin page (sign-ups on/off, email provider, health).
- **Data:** Supabase Postgres is the source of truth (one shared place = no double bookings). The host's **Google Sheet is a mirror** (P2). GitHub Pages has no backend, so local mode only works in one browser.
- **Lite link** (no-signup link with WhatsApp/email confirmation): under evaluation.

## Five layers
1. Screens (`apps/web/src/pages`)
2. Design system (`apps/web/src/components/ui`, tokens in `apps/web/src/styles/tokens.css`)
3. Core logic (`supabase/functions/_shared/core`) — shared by web, functions, tests, later Docker
4. API runtime (Supabase edge functions now; Node in Docker P8; Cloudflare Workers P10)
5. Data and integrations (Postgres/SQLite, Google, AI providers)

Only layers 4 and 5 change between hosting modes.

## Request flows
- **Sign-in:** Google's own button gives the page an ID token -> `supabase.auth.signInWithIdToken` (redirect sign-in as fallback). No calendar access yet.
- **Connect Google:** popup returns a one-time code -> `google-calendar` function exchanges it, encrypts the refresh token, saves it in `google_tokens`.
- **A booking link is opened or shared:** Cloudflare runs `apps/web/functions/u/[[path]].ts` for `/u/*` only: for WhatsApp and other preview readers it adds the host's name; everyone else gets the normal page. See `modules/whatsapp.md`.
- **First view of a booking page:** `index.html` itself calls `slots` with `action: page` -> profile, meetings and 8 days of free times in one answer. See "Speed" in `modules/booking-engine.md`.
- **Book:** limits + bot check -> re-check the time (hours, rules, fresh Google busy times) -> insert (the database refuses overlaps) -> Google event + invite with the guest's private link -> sheet row. Google trouble never blocks a booking.
- **Move or cancel:** the guest's private link -> `manage`; the host's Cancel -> `host-actions`. Both update Google and the sheet.
- **Visits:** one small batch when a page is left -> `track` -> `events` -> totals on the host's Insights page.

## Tables
See `modules/data.md` (who may do what) and `database-changes.md` (what each SQL file did).
