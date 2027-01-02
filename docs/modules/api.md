# Public API and website embed

User guide: `/developers` (page `apps/web/src/pages/Developers.tsx`). Machine-readable: `apps/web/public/openapi.json`.

## How it works
- **Embed:** `apps/web/public/embed.js` puts `/embed/<name>` (`pages/Embed.tsx`) in an iframe, inline or in a pop-up. The page tells the website around it only its height and, after a booking, the meeting and time.
- **API:** function `api` -> `_shared/public-api.ts`. The host's key is hashed and looked up by `use_api_key()`; every answer is limited to that host. Bookings go through `book()` and `changeBooking()`, the same code as the booking page.
- **The host's own questions:** bookings list the answers under `guest.answers`. A booking made through the API is asked none, so its list is empty.
- **Meetings that ask guests to sign in with Google:** the API may book them without it, because the host's key is trusted; such a booking is not marked as a proven email. In the embed the guest gets a link to a new tab, so the website is not told about that booking.
- **Keys:** made in the dashboard: My Home -> Your setup -> Website and API (`ApiKeys.tsx`) by `create_api_key()` (migration 0010): shown once, only the SHA-256 is stored, at most 5, read-only or full access, removable at once.

## What can go wrong
| Risk | Guard |
|---|---|
| Clickjacking through the embed | Only `/embed/` may be framed: header rule in `vite.config.ts`, the script in `index.html`, and `OnlyEmbedIsFramed` in `App.tsx`. All its links open a new tab. e2e checks that other pages refuse |
| Two `/embed/*` rules in `_headers` | Cloudflare kept only the last one (seen live, 15 Dec 2026). Keep one block per path |
| A key pasted into a web page | No CORS headers, so browsers can't use it; the guide says servers only |
| A leaked key | Remove it; it stops at once. Limits per key, and the limits per guest email and host still apply |
| Another host's booking id | Answers 404, like a missing one (tested) |
| Docs drift from the API | `_shared/developer-docs.test.ts` compares the guide, openapi.json and `ROUTES` |

## Not built yet
Webhooks, MCP, a nicer API address. A Cloudflare function in front of the API would give one, but once a Pages project has functions, requests can count against a daily limit, so it needs care (https://developers.cloudflare.com/pages/functions/routing/).

## How to test
- `pnpm test` (`public-api.test.ts`, `schema.test.ts`), `E2E_ROUTER=path pnpm e2e` (embed on another website).
- Live: `curl -I https://<site>/embed/<name>` has no `X-Frame-Options`; `/app` has `DENY`. `GET /v1/me` without a key answers 401.
