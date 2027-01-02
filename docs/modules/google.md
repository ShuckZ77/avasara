# Google APIs

> Status (30 Dec 2026, Phase 0.3): only non-sensitive permissions. Calendar = `calendar.freebusy` + `calendar.app.created` (a calendar of Avasara's own); sheet = `drive.file`; plus `openid email`. No Gmail, no `calendar.events.owned`. If a scope or what we store changes, update the privacy policy ("Google user data") in the same change: Google checks that they match.

All Google calls live in `supabase/functions/_shared/google.ts`; what to tell Google about a booking, and when to try again, in `calendar-sync.ts`. Tests pass in a fake `fetch` or a fake calendar; they never reach Google.

## How it works

| Call | Endpoint | Used for |
|---|---|---|
| Free/busy | `POST https://www.googleapis.com/calendar/v3/freeBusy` | Busy blocks on the main calendar and the Avasara calendar, for slot math. Also on up to 10 calendars the host chose |
| List calendars | `GET .../users/me/calendarList` | Once, when the host chooses which calendars block time |
| Make the calendar | `POST .../calendar/v3/calendars` | The "Avasara" calendar, once per host (again if they delete it) |
| Create event | `POST .../calendars/{avasara}/events?conferenceDataVersion=1&sendUpdates=all` | Booking with a Meet link; Google emails the guest the invite |
| Read event | `GET .../events/{id}` | After a 409: is the event from an earlier try, or one the host deleted? |
| Read an event's status | `GET .../events/{id}?fields=status,organizer/self` | When the host opens Bookings: did they delete it in Google? |
| Update / delete event | `PATCH` / `DELETE .../events/{id}?sendUpdates=all` | Reschedule and cancel; Google emails the guest |
| Sheet + Drive file | Sheets API + Drive `files.create` (`drive.file`) | Bookings sheet in the host's Drive |

Meet links: a fresh `conferenceData.createRequest.requestId` for every try (Google ignores a repeated one, and the event would get no link) and `conferenceSolutionKey.type = 'hangoutsMeet'`.

## When Google fails (2 Jan 2027)
- **One rule** (`tellGoogle` in `calendar-sync.ts`) for booking, moving and cancelling: the booking is saved first, then Google is made to match it. If that fails, it is tried again after the answer has gone out: 2, 10 and 30 seconds after the previous try (`later()` in `db.ts`). The last failure is logged as `background: calendar-create|move|cancel`. Nothing repairs it after that until the booking is moved or cancelled.
- **Two changes at the same moment** (a cancel during a move, say) can reach Google in the wrong order. So after every success the booking is read again, and Google is matched once more if it changed meanwhile (`settle`). An event that is gone is only made again if the booking still stands. Tested in `calendar-sync.test.ts`.
- **Removing** also tries the following event ids when the saved event is already gone: a try that timed out may have made one we never heard about.
- **Never an old event:** the booking is read again before each try and once after, so one that was moved or cancelled meanwhile ends up right.
- **Never two events:** the event id is the booking id without hyphens (`eventIdFor`; Google allows a-v and 0-9). 409 "already exists" means an earlier try worked: the event is read back and used.
- **The host deleted the event or the Avasara calendar:** a move gets 404, 410 or an event with status `cancelled`, and makes a new event (same id + `r1`, `r2`..., since a deleted event keeps its id). After a signed-in move (the host's, or "I'm attending") the new invite has no "Reschedule or cancel" line: the guest's private token isn't stored.
- **"Removed in Google: cancel this booking?"** (`removedInGoogle` in `host-api.ts`, `useRemovedInGoogle`): each time the host opens Bookings, the next 30 upcoming bookings with an event are looked up, one small call each, and only the status, and whether that calendar still owns the event, are read. Only Google's own `cancelled` on the calendar that owns it counts: an event moved to another calendar leaves a `cancelled` one behind, without its details, and the meeting still happens. "Not found", no access, another Google account or no answer shows nothing. So a deleted Avasara calendar shows nothing either. It only asks: nothing is cancelled until the host does it. Cancelling then emails nobody, so the host gets a ready message to send.
- **`invited`** in the answer means Google accepted this very change. After a failed try it is false even if the background try works a few seconds later. `inviteLater` then tells the confirmation page to say the invite may take a minute.
- **Time limits** (`withLimit`): 5 seconds for tokens, busy times and events; 20 for making a calendar (repeating that could make a second one), sheets and Drive.
- **Our own secret wrong** (`invalid_client`, `GoogleSetup`) is not "access removed" (`invalid_grant`, `GoogleRevoked`): hosts stay connected (only `unauthorized_client`, after the client ID itself was changed, asks them to reconnect), the log says `our-app-secret-refused`, `/health` shows `googleSetup: wrong` and the health check emails the owner.

## The Avasara calendar (owner's decision, 30 Dec 2026; for everyone since 0014)
- **Why:** Google won't verify an app whose home page is on pages.dev (it needs an owned domain), so sensitive permissions (events.owned, gmail.send) brought a warning screen and a 100-user cap. `calendar.app.created` ("Make secondary Google calendars, and see, create, change, and delete events on them") is non-sensitive (checked on the Data Access page), and so are `calendar.freebusy` and `drive.file`. Non-sensitive only: no review, no warning, no cap.
- **Where events go:** a calendar called "Avasara" in the host's own Google account (`profiles.avasara_calendar_id`, kept across reconnects; made again if deleted, noticed by a 404). Each event's calendar is saved in `bookings.google_calendar_id` so moves and cancels go to the right place. An in-person meeting's address is the event's location and a "Where" line in its text.
- **The host on their own booking:** added as a guest, so the booking also shows on their main calendar. Google never emails the person who made an event, so this is not an email alert (found in the 0.2 test).
- **Reminders:** each new event carries the host's own reminders (`profiles.remind_email_min`, `remind_popup_min`, migration 0014; set on My Home in the Google card). Default: an email an hour before, no extra pop-up (the copy on the main calendar brings the host's usual alert). Guests' reminders follow their own calendar.
- **Guest invite text:** HTML. Title "Meeting: Host and Guest"; then the host's invite message, how to join, "Need to change it? Reschedule or cancel up to 24 hours before." (a link to the guest's private page; the limit only when the booking has one), the guest's notes, answers to the host's questions (cut after 3,000 characters) and phone, and "Booked with Avasara, a free booking link." Everything people typed is escaped.
- **Where hosts connect:** last step of setup (`ConnectStep.tsx`; the link exists by then, "Not now" is fine), the Next step card and the Google card on My Home. All three go through `hooks/useGoogle.ts`; My Home asks `my_google_status` once for both cards. Google's script is loaded before the tap, or phones may block its window.
- **Asking for permissions:** each connect asks for exactly the scopes of the features that will be on (`scopesFor` in google-identity.ts) with `include_granted_scopes: false`. With `true`, Google bundles old grants (events.owned, gmail.send) into the request and shows its unverified-app screen (found in the 0.2 test). Every connect also asks for `openid email`, so the card can name the account and the host can be added to bookings; a connect with no address keeps the saved one.
- **Hosts from before 0014:** their mode becomes 'avasara'; My Home asks them to reconnect once. Until they do, bookings use their old main-calendar permission (busy times still checked). Old events on the main calendar keep `google_calendar_id = null`; once that permission is gone, Avasara can't move or delete them (logged; the booking itself still changes).

## More calendars that block time (code 2 Jan 2027; on after migration 0017)
- **The permission isn't kept.** Checking a calendar needs only `calendar.freebusy`, which hosts already gave. Only the list of names needs `calendar.calendarlist.readonly`. So My Home (`BusyCalendars.tsx`) asks for it on its own, the server reads the list once (`listCalendars` in `connect-api.ts`) and drops that access. It is not revoked: that would end the saved connection too. So Google may go on listing it under the host's third-party connections. The saved connection never changes, and Google's window opens again for the next change.
- **Google's page does not rate this permission** (read 2 Jan 2027). The owner checks it under Data Access before running 0017; the setting is hidden until then (`my_google_status` has no `busy_calendars`).
- **Stored:** ids only, in `google_tokens.busy_calendars` (server only). A calendar id can be a person's email address, so My Home gets only the number; the ids reach the browser only while the host has the list open. Disconnecting deletes them; connecting another account clears them (trigger).
- **Offered:** calendars the saved connection can really check, so not those of another Google account (AVA-1010). Left out: the main one (always checked), the Avasara one (always checked) and Google's own (holidays, birthdays).
- **Hidden calendars** (in Google Calendar's own list) are offered too, and one chosen earlier that is missing from the list is shown as "A calendar you chose earlier" while it still works. Otherwise the next Save would drop it without a word.
- **Another account connected while the list is open:** saving is refused (AVA-1010).
- **A chosen calendar that is deleted or no longer shared** is skipped; the main one must answer. The screen says so.

## Removed: booking emails from the host's Gmail (21-30 Dec 2026)
- Built 21 Dec (gmail.send, separate key in `google_mail`, migration 0012); removed in 0.3 (migration 0014 drops the table) because gmail.send is sensitive. Replacements: Google reminder emails (above) and, planned, phone/browser notifications at the moment of booking (`Sheets.notify` in booking-api.ts is kept as the hook; PM plans/host-notifications-plan.md). Code is in git history before commit "Phase 0.3".

## What can go wrong

| Risk | Example |
|---|---|
| Rate limits | Calendar API free tier: 10,000 requests/min per project, 600/min per user. A busy page polling freeBusy hits the per-user limit |
| Quota errors | 403 `rateLimitExceeded` or 429 |
| Wrong calendar | Host has several calendars; busy time on one they did not choose is ignored |
| Duplicate events | A try that timed out may have worked at Google. Guard: the event id comes from the booking (see above) |
| Invite spam reputation | `sendUpdates=all` to fake guest emails |
| Sheets limits | 300 write requests/min per project, no locking (this is why the database is the source of truth) |
| Access removed or expired | The connection is marked `broken`; booking carries on without the calendar, so guests may book over real meetings. Home asks the host to reconnect, the health check fails when it first breaks and again when booking pauses (`calendarsAlert`, 20-hour windows, because GitHub runs the check up to 18.6 hours apart; in between only a warning, so an email or two per event), and 48 hours after it broke booking pauses (`isPaused` in booking-api.ts, `PAUSE_AFTER_BROKEN_MS`): no free times, book and move refused with AVA-3009, cancel still works |
| Policy change | From Feb 2027 Google requires outside AI agents to reach Workspace data through its own MCP servers or CLI; affects P6 only if agents touch Google directly (ours go through the Avasara API) |

## Guard

- Busy times are asked for on every page view and again when booking (not cached, so a time the host just filled disappears at once).
- Google trouble never blocks a booking: it is logged, the booking goes on, and the calendar follows in the background.
- Spam guard from the booking engine doc applies before any invite is sent.
- The sheet is written in the background after the answer is sent (`later()` in `db.ts`), with up to 3 tries. Columns A-O are rewritten on every change; P (`host_notes`) only when the note changes, and never if the host already uses P. Q (`answers`, "Question: answer" on lines of its own) is written once with the row, because answers never change, and again by a full sync; its title is added to older sheets the first time there is an answer, and never if the host already uses Q (or deleted it: the booking is still written, without answers). "Update now" on Home does a full sync (`sheet-sync`).
- "Update now" when access was removed: the connection is marked `broken` and the host is told to reconnect (AVA-1002).
- `google_tokens.updated_at` is when the connection broke (it starts the 48 hours), so changing the sheet never touches it.
- A Meet link that arrives in the background is not in the sheet until the booking's next change or "Update now".
- A failed sheet write is logged and doesn't affect the booking; the row is written again on the next change.

## How to test

- Unit: `google.test.ts` (a small Google calendar with 409 and deleted events), `booking-api.test.ts`, `connect-api.test.ts`. End-to-end tests use local mode (no Google).
- Manual: book on a real test account; check the event, Meet link, and invite email arrive; cancel and check the event is removed.
