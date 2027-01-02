# Error codes

Format `AVA-<area><nn>`. Every error returned by an edge function is JSON: `{ "error": { "code": "AVA-3001", "message": "<safe text for the user>", "requestId": "<id>" } }`. The UI shows the message and, in debug mode, the code and requestId.

| Code | Area | Meaning | User sees | Fix / where to look |
| --- | --- | --- | --- | --- |
| AVA-1001 | Auth | Not signed in | "Please sign in again." | Session expired; sign in |
| AVA-1002 | Auth | Google refresh token missing, or Google says access was removed ("Update now" on the sheet) | "Reconnect Google to continue." | Sign-in did not request offline access; check `access_type=offline`, `prompt=consent` |
| AVA-1003 | Auth | Google refresh failed (revoked or expired) | "Google access was removed. Reconnect Google." | Host removed access or testing-mode token expired; set `google_tokens.status='broken'` |
| AVA-1004 | Auth | Missing scope | "Avasara needs calendar access. Reconnect Google." | Host unticked a permission on the consent screen |
| AVA-1005 | Auth | Sign-in failed or cancelled | "Sign-in didn't finish. Try again." | Google returned `?error=`, the code exchange failed, or the provider is not enabled in Supabase |
| AVA-1007 | Auth | Retired 30 Dec 2026 (booking emails removed in Phase 0.3) | - | Don't reuse |
| AVA-1008 | Auth | Retired 30 Dec 2026 (booking emails removed in Phase 0.3) | - | Don't reuse |
| AVA-1009 | Auth | The list of calendars was not allowed | "Google did not share the list of your calendars. Try again and allow it." | Host unticked `calendar.calendarlist.readonly` when choosing busy calendars |
| AVA-1010 | Auth | Another Google account was chosen for the list of calendars, or connected while the list was open | "That was another Google account. Choose (address), the one you connected." | Its calendars would never be checked by the saved connection |
| AVA-2001 | Host | Username not found | "This booking link doesn't exist." | Typo or deleted host |
| AVA-2002 | Host | Event type not found or inactive | "This meeting type isn't available." | Paused or deleted |
| AVA-2003 | Host | Host has no availability set | "No times are open yet." | Host must set hours |
| AVA-2004 | Host | Link name already taken | "That link name is taken. Try another." | Someone else has this handle; suggest variants |
| AVA-2005 | Host | Setup details invalid | "Check the setup details and try again." | Bad handle, name under 2 chars, no hours, end before start, two time ranges of one day that overlap, or empty meeting. Booking: also a web address in the guest's name ("Enter your name without a link."). Alerts: an unknown push service or broken key ("This browser's alert service isn't supported."; the log has the host name) |
| AVA-2006 | Host | Would leave no active meeting type | "Keep at least one active meeting type." | Pausing or deleting the last active one |
| AVA-2007 | Host | Booking not found | "That booking was not found." | Wrong id or another host's booking |
| AVA-2008 | Host | "Delete my account" while a meeting is not over (HTTP 409) | How many meetings, and "Cancel them in Bookings first, or wait until they are over." | `_shared/account-api.ts`; guests must never be left with a dead link |
| AVA-2009 | Host | "Delete my account" stopped half way (HTTP 503) | "We couldn't finish deleting your account. Try again..." and to connect Google again if they keep it | Sign-in service or database failed after Google access ended. The log line `account: delete` has the kind of error. Pressing again is safe |
| AVA-3001 | Booking | Slot no longer free | "Someone just took that time. Pick another." | Overlap constraint, Google busy re-check, or the second look right after saving (most per day, breaks) |
| AVA-3002 | Booking | Calendar event creation failed | "We couldn't create the meeting. The host has been notified." | See logs with requestId; Google 4xx/5xx |
| AVA-3003 | Booking | Form validation failed | Field-level messages | Check `form` schema |
| AVA-3004 | Booking | Too many attempts from this address, guest email, host page or booking (HTTP 429) | What happened, how long to wait and what to do instead (`limitMessage`) | Limits in `core/limits.ts`; the function log says which (`limited`) |
| AVA-3005 | Booking | Outside notice window or daily cap | "That time can't be booked anymore." | Event rules |
| AVA-3006 | Booking | Manage link invalid (wrong id or token) | "This booking link isn't valid. Check the link in your confirmation." | Token hash does not match; never reveal whether the id exists. Also the "Still coming?" link, which then says "This link isn't valid" |
| AVA-3007 | Booking | Booking already cancelled | "This booking was cancelled." | Reschedule attempted after cancel, or "Yes, I'm coming" to a cancelled booking |
| AVA-3009 | Booking | Booking paused: the host's Google connection has been broken for 48 hours (HTTP 409) | "Booking is paused for now: the host's calendar needs reconnecting. Please try again later." | `google_tokens.status = 'broken'`, `updated_at` older than 48 h; reconnecting clears it. Cancel still works |
| AVA-3010 | Booking | The guest tried to move or cancel a meeting that has started (HTTP 409). Hosts and their API may | "This meeting has already started, so it can't be moved or cancelled here. Contact the host instead." | `guest` in `changeBooking` (booking-api.ts): private link and "I'm attending"; `coming-api.ts`: "Still coming?" |
| AVA-3011 | Booking | The guest tried to move or cancel after the host's time limit (HTTP 409). Hosts and their API may | "It's too late to change this booking here. Contact the host." | `changeUntil` in `core/changes.ts`, the rule stored in `bookings.change_notice_min`. The guest may still say "I can't come" (`cantCome`), which cancels and sets `late_cancel` |
| AVA-3012 | Booking | The answers don't fit the host's questions as they are now (HTTP 409) | "The questions changed. Check your answers and confirm again." | `checkAnswers` in `core/questions.ts`. The host changed a question while the guest was typing, or the page is an old one. Nothing was booked |
| AVA-3013 | Booking | The meeting asks guests to sign in with Google, and the sign-in is missing, refused or older than an hour (HTTP 403) | "This host asks guests to sign in with Google. Sign in and confirm again." The form says it in its own words and keeps the answers | `googlePerson` in `_shared/google-id.ts`, `event_types.guest_google`. For everyone at once: `GOOGLE_CLIENT_ID` (Supabase) and `VITE_GOOGLE_CLIENT_ID` (GitHub) are not the same. Google's keys can't be read: AVA-9001 |
| AVA-3008 | Booking | Bot check failed or missing (HTTP 403) | "We couldn't check that you're human. Try again, or use another browser if it keeps happening." | Turnstile; function log `bot`: no-token / refused + Cloudflare's error codes |
| AVA-4001 | Google | Google rate limit (429 / 403 usageLimits) | "Busy right now, try again in a minute." | Back-off and retry |
| AVA-4002 | Google | Google server error | Same as above. "Delete my account": "We couldn't reach Google to make sure the guests of your cancelled meetings know..." (HTTP 503) | Retry with back-off |
| AVA-5001 | AI | AI reply was not valid JSON for the schema | (none; calendar shows normally) | Fall back to the normal calendar; log the provider and model |
| AVA-5002 | AI | AI provider quota or key error | "AI help is off right now." | Free-tier limit hit or bad key; hide the AI box |
| AVA-6001 | API | Key missing, wrong or removed (HTTP 401) | "Missing or wrong API key..." | Keys are `avk_` + 64 hex; only the hash is stored |
| AVA-6002 | API | Read-only key tried to change something (HTTP 403) | "This key can only read..." | Make a key with full access |
| AVA-6003 | API | No such address (HTTP 404) | "There is nothing at ..." | `ROUTES` in `_shared/public-api.ts` |
| AVA-9001 | System | Unexpected error | "Something went wrong. Try again." | Logs with requestId |
| AVA-9003 | System | Network unreachable | "Can't reach Avasara. Check your connection and try again." | Offline or Supabase down; reads were already retried 3 times. On Confirm booking (and with AVA-9001) the guest stays on the form with the time kept, since the booking may have gone through; if the retry then gets AVA-3001 for that same time, the page says it was most likely them |
