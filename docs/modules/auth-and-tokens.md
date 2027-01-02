# Sign-in and Google tokens

## How it works

1. **Sign in** asks Google only who the host is (`openid email profile`). Google's button returns an ID token; Supabase checks it with a one-time nonce (`lib/google-identity.ts`).
2. **Connect Calendar or the sheet** is separate, when the host turns it on: a popup asks for exactly the permissions of the features that will be on, never old ones (`calendar.freebusy` + `calendar.app.created`, and/or `drive.file`, plus `openid email`; `include_granted_scopes: false`), and returns a one-time code. All non-sensitive since Phase 0.3 (30 Dec 2026).
3. The `google-calendar` function swaps the code for tokens (the client secret stays on the server), checks the permissions, encrypts the refresh token (AES-GCM, key in the `TOKEN_ENCRYPTION_KEY` secret) and saves it in `google_tokens`.
4. When a function needs Google, it decrypts that token, gets a one-hour access token and reuses it from memory for 45 minutes (`token-cache.ts`).
5. **Disconnect** asks Google to cancel the access and deletes the row either way. The answer's `revoked` is false when Google did not confirm (slow, or an error; "already gone" counts as confirmed): the Google card then links to myaccount.google.com/connections.

## Guests who sign in with Google (Phase 2.2)

A host can turn on "Guests must sign in with Google" for a meeting type (Booking rules, `event_types.guest_google`, from 0016). Off by default: it stops fake bookings, and some guests will leave.

1. The booking page shows Google's button in place of Name and Email (`components/booking/GuestGoogle.tsx`, loaded only for such meetings). Basic sign-in: no permission, no account, nothing from Supabase Auth.
2. The ID token goes to `book` as `guest.credential`. `_shared/google-id.ts` checks the signature with Google's public keys, that it was made for our client ID, by Google, less than an hour ago, and that Google has verified the email. Name and email then come from the token; what the browser typed is ignored.
3. Saved: name, email and `bookings.guest_verified`. The token itself stays in the page's memory and is never stored or logged. The host reads "· Google email" after the address: the email is proven, not who the person is.

- **Who may skip it** is decided on the server, never by something in the request: an API key (`api`), and the host's own session for "Book next" (`host-actions { action: 'host-book' }`, `hostBook`), only on the host's own page.
- **Google's keys can't be read:** AVA-9001, try again. Never a booking without the check.
- **`GOOGLE_CLIENT_ID`** (functions) and `VITE_GOOGLE_CLIENT_ID` (site) must be the same ID, as for the calendar. A build without one hides the switch.
- **Inside another website** (`/embed`) the guest gets a link to the same meeting in a new tab. **Inside another app's browser**, where Google refuses sign-in, a link to copy (`insideAnApp` in `lib/google-identity.ts`). For an app it doesn't know, the same link appears once Google's button was tapped. Which apps really open links that way is not tested on phones yet.

## What can go wrong

| Risk | Example |
|---|---|
| No refresh token | Google only returns it on first consent; a second sign-in has none |
| Token leak | Refresh token logged, sent to the browser, or readable through the API |
| Revoked access | Host removes Avasara in their Google account settings |
| Testing-mode expiry | While the OAuth app is in "Testing", refresh tokens expire after 7 days |
| 100-user cap | Unverified apps with sensitive scopes are capped at 100 users |
| Scope creep | Asking for Gmail or Drive at sign-up scares hosts away |
| Session theft | Supabase JWT stolen from the browser |

## Guard

- The popup code flow returns a refresh token on every connect.
- `google_tokens` has RLS on with **no** policies, so only the service role (Edge Functions) can read it. Never select it from the browser.
- Logs never include tokens, codes, or emails (rule 9 in AGENTS.md). Use the `requestId` instead.
- On `invalid_grant`, set `google_tokens.status = 'broken'`, log AVA-1003, keep the booking page working without Google, and ask the host to reconnect on Home.
- Testing-mode 7-day expiry is expected during the showcase. Note it in the demo and submit for verification in P7.
- `VAPID_KEY` (phone alerts, [alerts.md](alerts.md)) is made once with `node scripts/make-push-key.mjs` and lives only in Supabase secrets. The browser gets the public half from `push-status`. A new key turns alerts off on every device.
- Ask for each scope only when its feature is switched on.

## The "Still coming?" link

- **Address:** `<site>/c/<booking id>#<token>`, in the host's reminder. The part after `#` never reaches a server when the page opens.
- **Token:** the first 128 bits of an HMAC of `coming|` + our server key over the booking id (`comingToken` in `db.ts`). Worked out each time, stored nowhere, compared in constant time. It opens one booking on `/c` only: it is not the private link's token, and `manage get` refuses it.
- **What it can do:** say yes, or cancel ("I can't come"). It can't move, and the page never shows the phone, email, notes, answers, address, join link or private link, because hosts paste it in chats.
- **Opening changes nothing.** WhatsApp, Gmail and virus scanners open links by themselves. Only a press on a button sends an answer, by POST (`coming-yes`, `coming-no`). Never add an address that answers by itself, such as `?answer=yes`.
- **If the Supabase server key is ever replaced**, links already sent stop working: the page says "This link isn't valid". The next reminder carries a new one.

## How to test

- Unit: encrypt then decrypt returns the same value; a wrong key fails.
- Manual: sign in, check `google_tokens` has one row with ciphertext (not a readable token); revoke at myaccount.google.com/permissions, load the booking page, confirm the reconnect banner and AVA-1003 in the debug panel.

## Delete my account, download my data (Profile)

**Download:** the browser builds one JSON file (`lib/my-data.ts`) from rows the host may already read (`store.exportMyData()`): profile, hours, meeting types, bookings with notes. No tokens, hashes or ids of our tables. It asks for every page of 1,000 bookings, and fails rather than leave notes or links out.

**Delete:** `host-actions { action: 'delete-account', confirm }` (`_shared/account-api.ts`). No new SQL. In this order:
1. Who: only from the verified session. An id in the request is ignored. The host types their link name; the server checks it too.
2. Meetings: refused (AVA-2008) while one is not cancelled and not over. After deletion the guest's private link is dead, and Avasara never emails guests by itself. So the host cancels each one first (Google tells that guest), or waits until it is over.
3. Cancelled meetings that are not over: remove their events in Google once more, while we still may. A cancel Google missed is tried again in the background for 42 seconds, and that stops working once access ends. Google can't be reached: stop here (AVA-4002), nothing is deleted. Google refuses for good (access removed): carry on.
4. Google: ask Google to end the access. Confirmed: delete the token row. Not confirmed: the row stays until step 6 deletes it, so a second try asks Google again; the account still goes, and the last screen links to the Google Account page.
5. Check the meetings once more, because someone may have booked meanwhile.
6. Delete the sign-in (`auth.admin.deleteUser`). Every table hangs on it with `on delete cascade`, so the database deletes all rows in the same transaction: all or nothing (`schema.test.ts`).
7. The browser signs out.

**If it stops half way:** pressing the button again is safe. Before step 6 the account is still there, at worst without Google, and the message says so (AVA-2009). After it, a real session without an account (`user_not_found`) counts as done. Another open tab is signed out on its next load, because a profile without a sign-in can't be made (23503).

**What stays:** the link name for 12 months, without an owner (0015); anonymous visit counts without the host; events and sheets in the host's own Google account; the encrypted nightly copies for up to 30 days; bookings they made with other hosts. An account that never finished setup has no link name and no Profile page: the owner deletes it in Supabase on request.

**Check once in the live project:** Supabase can also write sign-in events to our database (`auth.audit_log_entries`). Those rows are not tied to the user, so deleting the account leaves them, and the privacy page doesn't mention them. Supabase > Authentication > Audit Logs: turn "Write audit logs to the database" off, then clear the old rows once. https://supabase.com/docs/guides/auth/audit-logs
