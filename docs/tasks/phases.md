# Phases P1 to P10 (outlines)

About one week each (~15 to 20 hours). At the start of a phase, ask your agent:

```
Read AGENTS.md, docs/progress.md and the P<n> section of docs/tasks/phases.md.
Split it into 4 to 6 task files named p<n>-01.md ... using the template in docs/tasks/README.md.
Do not write code yet.
```

At the end of each phase: re-read the docs it touched, fix anything stale, add a row to the review log in `docs/progress.md`.

## P1 Booking polish
Reschedule and cancel links for guests; confirmation and reminder emails from the host's Gmail (`gmail.send`, asked only when turned on); SMTP/Resend fallback; choose which calendars count as busy; date overrides; anti-spam (rate limits, Turnstile, AVA-3004). Docs: booking-engine, google, auth-and-tokens.

## P2 Your data in your Google
Bookings mirrored to a Sheet and email copies to a "Bookings" folder in the host's Drive (`drive.file` only); write queue because of the Sheets 300 writes/min limit; "Rebuild sheet" button. Docs: google, data.

## P3 Share anywhere
Form builder (custom questions per event type); link-in-bio host page; QR codes; Open Graph previews served from an Edge Function; one-tap WhatsApp reminder buttons. Docs: whatsapp, design.

## P4 AI helpers
Bring-your-own key settings (Groq, Gemini, OpenAI-compatible), encrypted; paste-to-propose; ask-to-book on the booking page; event description writer; reply drafts. Docs: ai.

## P5 Open API
Public REST API with per-host keys; webhooks (booking created, cancelled); org intake form → booking; embeddable web component widget. Docs: data, booking-engine, new `docs/modules/api.md`.

## P6 AI agents (MCP)
MCP server over the P5 API: list event types, find slots, request booking; guest confirms by email; per-key rate limits; host off switch. Docs: ai, new `docs/modules/mcp.md`.

## P7 Launch polish
Hindi (i18n files, language auto-detect); accessibility pass; demo video and README; submit Google OAuth verification (privacy policy, homepage, scope reasons, demo video); launch on Product Hunt, Hacker News (Show HN), r/selfhosted. Docs: design, auth-and-tokens.

## P8 Docker self-host
Node server running the same `core/` code; SQLite via Drizzle; one `docker compose up`; `docs/self-hosting.md`. Docs: data, new `docs/modules/self-host.md`.

## P9 Sheets-only mode
Google Apps Script backend in the host's own account; front end on Pages talks to it; quota notes. Docs: google, data.

## P10 Hosted cloud
Cloudflare Pages + Workers (Hono) + Postgres; instance admin; usage limits; cloud-only extras live in the private repo. Docs: architecture, data.
