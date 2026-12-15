# Google APIs

> Status (15 Dec 2026): Calendar (busy times, events with Meet, move, cancel) and the bookings sheet are live in `_shared/google.ts`. If a scope or what we store changes, update the privacy policy ("Google user data") in the same change: Google checks that they match.

All Google calls live in `supabase/functions/_shared/google.ts`. In tests, `GOOGLE_FAKE=1` swaps in `google.fake.ts`, which returns fixed busy blocks and fake event ids.

## How it works

| Call | Endpoint | Used for | Phase |
|---|---|---|---|
| Free/busy | `POST https://www.googleapis.com/calendar/v3/freeBusy` | Host's busy blocks for slot math | MVP |
| Create event | `POST .../calendars/primary/events?conferenceDataVersion=1&sendUpdates=all` | Booking with a Meet link; Google emails the invite | MVP |
| Update / delete event | `PATCH` / `DELETE .../events/{id}?sendUpdates=all` | Reschedule and cancel | MVP / P1 |
| Send email | `POST https://gmail.googleapis.com/gmail/v1/users/me/messages/send` | Confirmation from the host's own Gmail | P1 |
| Sheet + Drive file | Sheets API + Drive `files.create` (`drive.file`) | Bookings mirror and email copies in the host's Bookings folder | P2 |

Meet links: set `conferenceData.createRequest.requestId` to the booking id and `conferenceSolutionKey.type = 'hangoutsMeet'`.

## What can go wrong

| Risk | Example |
|---|---|
| Rate limits | Calendar API free tier: 10,000 requests/min per project, 600/min per user. A busy page polling freeBusy hits the per-user limit |
| Quota errors | 403 `rateLimitExceeded` or 429 |
| Wrong calendar | Host has several calendars; busy time on a second one is ignored |
| Duplicate events | Retry after a timeout creates two events |
| Invite spam reputation | `sendUpdates=all` to fake guest emails |
| Sheets limits | 300 write requests/min per project, no locking (this is why the database is the source of truth) |
| Policy change | From Feb 2027 Google requires outside AI agents to reach Workspace data through its own MCP servers or CLI; affects P6 only if agents touch Google directly (ours go through the Avasara API) |

## Guard

- Cache freeBusy per host for 60 seconds; re-check only on booking.
- Retry 429/5xx with backoff up to 3 times; then AVA-4001 (rate limit) or AVA-4002 (server error).
- Host picks which calendars count as busy (P1); MVP uses `primary`.
- Use the booking id as the event's idempotency key (`requestId`) and save `google_event_id` before retrying.
- Spam guard from the booking engine doc applies before any invite is sent.
- Sheet writes go through a queue (P2) and can lag; the database never waits on Sheets.

## How to test

- Unit: `google.fake.ts` drives the slot and booking tests.
- E2E: Playwright runs with `GOOGLE_FAKE=1`.
- Manual: book on a real test account; check the event, Meet link, and invite email arrive; cancel and check the event is removed.
