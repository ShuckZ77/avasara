# Google APIs

> Status (30 Dec 2026, Phase 0.3): only non-sensitive permissions. Calendar = `calendar.freebusy` + `calendar.app.created` (a calendar of Avasara's own); sheet = `drive.file`; plus `openid email`. No Gmail, no `calendar.events.owned`. If a scope or what we store changes, update the privacy policy ("Google user data") in the same change: Google checks that they match.

All Google calls live in `supabase/functions/_shared/google.ts`. Tests pass in a fake `fetch` or a fake calendar; they never reach Google.

## How it works

| Call | Endpoint | Used for |
|---|---|---|
| Free/busy | `POST https://www.googleapis.com/calendar/v3/freeBusy` | Busy blocks on the main calendar and the Avasara calendar, for slot math |
| Make the calendar | `POST .../calendar/v3/calendars` | The "Avasara" calendar, once per host (again if they delete it) |
| Create event | `POST .../calendars/{avasara}/events?conferenceDataVersion=1&sendUpdates=all` | Booking with a Meet link; Google emails the guest the invite |
| Update / delete event | `PATCH` / `DELETE .../events/{id}?sendUpdates=all` | Reschedule and cancel; Google emails the guest |
| Sheet + Drive file | Sheets API + Drive `files.create` (`drive.file`) | Bookings sheet in the host's Drive |

Meet links: set `conferenceData.createRequest.requestId` to the booking id and `conferenceSolutionKey.type = 'hangoutsMeet'`.

## The Avasara calendar (owner's decision, 30 Dec 2026; for everyone since 0014)
- **Why:** Google won't verify an app whose home page is on pages.dev (it needs an owned domain), so sensitive permissions (events.owned, gmail.send) brought a warning screen and a 100-user cap. `calendar.app.created` ("Make secondary Google calendars, and see, create, change, and delete events on them") is non-sensitive (checked on the Data Access page), and so are `calendar.freebusy` and `drive.file`. Non-sensitive only: no review, no warning, no cap.
- **Where events go:** a calendar called "Avasara" in the host's own Google account (`profiles.avasara_calendar_id`, kept across reconnects; made again if deleted, noticed by a 404). Each event's calendar is saved in `bookings.google_calendar_id` so moves and cancels go to the right place.
- **The host on their own booking:** added as a guest, so the booking also shows on their main calendar. Google never emails the person who made an event, so this is not an email alert (found in the 0.2 test).
- **Reminders:** each new event carries the host's own reminders (`profiles.remind_email_min`, `remind_popup_min`, migration 0014; set on My Home in the Google card). Default: an email an hour before, no extra pop-up (the copy on the main calendar brings the host's usual alert). Guests' reminders follow their own calendar.
- **Guest invite text:** HTML. Title "Meeting: Host and Guest"; then the host's invite message, how to join, "Need to change it? Reschedule or cancel" (a link to the guest's private page), the guest's notes and phone under their name, and "Booked with Avasara, a free booking link." Everything people typed is escaped.
- **Asking for permissions:** each connect asks for exactly the scopes of the features that will be on (`scopesFor` in google-identity.ts) with `include_granted_scopes: false`. With `true`, Google bundles old grants (events.owned, gmail.send) into the request and shows its unverified-app screen (found in the 0.2 test). Every connect also asks for `openid email`, so the card can name the account and the host can be added to bookings; a connect with no address keeps the saved one.
- **Hosts from before 0014:** their mode becomes 'avasara'; My Home asks them to reconnect once. Until they do, bookings use their old main-calendar permission (busy times still checked). Old events on the main calendar keep `google_calendar_id = null`; once that permission is gone, Avasara can't move or delete them (logged; the booking itself still changes).

## Removed: booking emails from the host's Gmail (21-30 Dec 2026)
- Built 21 Dec (gmail.send, separate key in `google_mail`, migration 0012); removed in 0.3 (migration 0014 drops the table) because gmail.send is sensitive. Replacements: Google reminder emails (above) and, planned, phone/browser notifications at the moment of booking (`Sheets.notify` in booking-api.ts is kept as the hook; PM plans/host-notifications-plan.md). Code is in git history before commit "Phase 0.3".

## What can go wrong

| Risk | Example |
|---|---|
| Rate limits | Calendar API free tier: 10,000 requests/min per project, 600/min per user. A busy page polling freeBusy hits the per-user limit |
| Quota errors | 403 `rateLimitExceeded` or 429 |
| Wrong calendar | Host has several calendars; busy time on a second one is ignored |
| Duplicate events | Retry after a timeout creates two events |
| Invite spam reputation | `sendUpdates=all` to fake guest emails |
| Sheets limits | 300 write requests/min per project, no locking (this is why the database is the source of truth) |
| Access removed or expired | The connection is marked `broken`; booking carries on without the calendar, so guests may book over real meetings. Home asks the host to reconnect, the 6-hourly health check fails when it first breaks and again when booking pauses (`calendarsAlert`, 7-hour windows; in between only a warning, so one email per event, not every 6 hours), and 48 hours after it broke booking pauses (`isPaused` in booking-api.ts, `PAUSE_AFTER_BROKEN_MS`): no free times, book and move refused with AVA-3009, cancel still works |
| Policy change | From Feb 2027 Google requires outside AI agents to reach Workspace data through its own MCP servers or CLI; affects P6 only if agents touch Google directly (ours go through the Avasara API) |

## Guard

- Busy times are asked for on every page view and again when booking (not cached, so a time the host just filled disappears at once).
- Google trouble never blocks a booking: it is logged and the booking goes on without the calendar. (No automatic retry yet.)
- Host picks which calendars count as busy (P1); MVP uses `primary`.
- Use the booking id as the event's idempotency key (`requestId`) and save `google_event_id` before retrying.
- Spam guard from the booking engine doc applies before any invite is sent.
- The sheet is written in the background after the answer is sent (`later()` in `db.ts`), with up to 3 tries. Columns A-O are rewritten on every change; P (`host_notes`) only when the note changes, and never if the host already uses P. "Update now" on Home does a full sync (`sheet-sync`).
- A failed sheet write is logged and doesn't affect the booking; the row is written again on the next change.

## How to test

- Unit: `google.test.ts`, `booking-api.test.ts`, `connect-api.test.ts`. End-to-end tests use local mode (no Google).
- Manual: book on a real test account; check the event, Meet link, and invite email arrive; cancel and check the event is removed.
