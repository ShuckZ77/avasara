# Google APIs

> Status (15 Dec 2026): Calendar (busy times, events with Meet, move, cancel) and the bookings sheet are live in `_shared/google.ts`. If a scope or what we store changes, update the privacy policy ("Google user data") in the same change: Google checks that they match.

All Google calls live in `supabase/functions/_shared/google.ts`. Tests pass in a fake `fetch` or a fake calendar; they never reach Google.

## How it works

| Call | Endpoint | Used for | Phase |
|---|---|---|---|
| Free/busy | `POST https://www.googleapis.com/calendar/v3/freeBusy` | Host's busy blocks for slot math | MVP |
| Create event | `POST .../calendars/primary/events?conferenceDataVersion=1&sendUpdates=all` | Booking with a Meet link; Google emails the invite | MVP |
| Update / delete event | `PATCH` / `DELETE .../events/{id}?sendUpdates=all` | Reschedule and cancel | MVP / P1 |
| Send email | `POST https://gmail.googleapis.com/gmail/v1/users/me/messages/send` | Confirmation from the host's own Gmail | P1 |
| Sheet + Drive file | Sheets API + Drive `files.create` (`drive.file`) | Bookings mirror and email copies in the host's Bookings folder | P2 |

Meet links: set `conferenceData.createRequest.requestId` to the booking id and `conferenceSolutionKey.type = 'hangoutsMeet'`.

## Avasara calendar mode (owner's decision, 30 Dec 2026)
- Why: Google won't verify an app whose home page is on pages.dev, so sensitive permissions (events.owned, gmail.send) leave a warning screen and a 100-user cap. `calendar.app.created` ("Make secondary Google calendars, and see, create, change, and delete events on them") is non-sensitive (checked on the Data Access page), and so are `calendar.freebusy` and `drive.file`.
- How: `profiles.calendar_mode` ('primary' | 'avasara', migration 0013; only the owner can set it while testing). In Avasara mode the connect step asks for `APP_CALENDAR_SCOPES`, makes a calendar called "Avasara" (`profiles.avasara_calendar_id`, kept across reconnects), books into it with the host added as a guest (so it also shows on their main calendar; Google sends the creator no email, so this is not an email alert: found in the 0.2 test, 30 Dec). Instead every event asks Google for a reminder email to the host 1 hour before (plus a 10-minute pop-up on the main calendar; on the Avasara calendar the invitation copy brings the usual pop-up). The guest's invite text is HTML: "Reschedule or cancel" is a link, and everything people typed is escaped, checks busy times on the main calendar and the Avasara one, and remembers each event's calendar in `bookings.google_calendar_id` so moves and cancels go to the right place. A deleted Avasara calendar is noticed (404) and made again.
- Old bookings on the main calendar keep `google_calendar_id = null`; once the events.owned permission is gone, Avasara can't move or delete those Google events (logged, the booking itself still changes).
- Every calendar and sheet connect also asks for `openid email` (no review). Without it a fresh grant carries no address: the card can't say which account is connected, and in Avasara mode the host isn't added to the booking, so gets no invitation (found in the owner's test, 30 Dec). A connect that brings no address keeps the saved one.
- To test on one account (SQL editor): `update public.profiles set calendar_mode = 'avasara' where handle = '<link name>';` then My Home -> Reconnect.

## Booking emails (from the host's own Gmail, to the host)
- Turned on under Home -> Google -> Booking emails. A separate Google key with only `gmail.send` (plus `openid email` for the address), asked with `include_granted_scopes: false`, stored encrypted in `google_mail` (migration 0012). Plan and reasons: `plans/booking-emails-plan.md` in the PM workspace.
- Sent after a guest (or the host's API program) books, moves or cancels: `Sheets.notify` in booking-api.ts -> `emailHost` in db.ts, in the background with 3 tries; texts in `host-mail.ts`. The host's own changes in the app send nothing. Also "your Google Calendar connection stopped", once, when the calendar key is first marked broken.
- "Turn off" only pauses (`notify = false`): Google's revoke removes everything the app was granted, the calendar's access too, so we never revoke for email alone. "Disconnect Google" revokes and deletes both keys.
- Known edge: reconnecting the calendar while emails are on gives a calendar key that also covers Gmail (incremental authorisation); a password change then stops the calendar too. Home, the health check and the 48-hour pause cover it.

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
