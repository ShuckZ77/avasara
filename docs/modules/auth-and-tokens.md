# Sign-in and Google tokens

## How it works

1. **Sign in** asks Google only who the host is (`openid email profile`). Google's button returns an ID token; Supabase checks it with a one-time nonce (`lib/google-identity.ts`).
2. **Connect Calendar or the sheet** is separate, when the host turns it on: a popup asks for exactly the permissions of the features that will be on, never old ones (`calendar.freebusy` + `calendar.app.created`, and/or `drive.file`, plus `openid email`; `include_granted_scopes: false`), and returns a one-time code. All non-sensitive since Phase 0.3 (30 Dec 2026).
3. The `google-calendar` function swaps the code for tokens (the client secret stays on the server), checks the permissions, encrypts the refresh token (AES-GCM, key in the `TOKEN_ENCRYPTION_KEY` secret) and saves it in `google_tokens`.
4. When a function needs Google, it decrypts that token, gets a one-hour access token and reuses it from memory for 45 minutes (`token-cache.ts`).
5. **Disconnect** asks Google to cancel the access and deletes the row either way. The answer's `revoked` is false when Google did not confirm (slow, or an error; "already gone" counts as confirmed): the Google card then links to myaccount.google.com/connections.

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
- Ask for each scope only when its feature is switched on.

## How to test

- Unit: encrypt then decrypt returns the same value; a wrong key fails.
- Manual: sign in, check `google_tokens` has one row with ciphertext (not a readable token); revoke at myaccount.google.com/permissions, load the booking page, confirm the reconnect banner and AVA-1003 in the debug panel.

## Delete my account, download my data (Profile)

**Download:** the browser builds one JSON file (`lib/my-data.ts`) from rows the host may already read (`store.exportMyData()`): profile, hours, meeting types, bookings with notes. No tokens, hashes or ids of our tables. It asks for every page of 1,000 bookings, and fails rather than leave notes or links out.

**Delete:** `host-actions { action: 'delete-account', confirm }` (`_shared/account-api.ts`). No new SQL. In this order:
1. Who: only from the verified session. An id in the request is ignored. The host types their link name; the server checks it too.
2. Meetings: refused (AVA-2008) while one is not cancelled and not over. After deletion the guest's private link is dead, and Avasara never emails guests by itself. So the host cancels each one first (Google tells that guest), or waits until it is over.
3. Google: ask Google to end the access, then delete the token row. Not confirmed: the account still goes, and the last screen links to the Google Account page.
4. Check the meetings once more, because someone may have booked meanwhile.
5. Delete the sign-in (`auth.admin.deleteUser`). Every table hangs on it with `on delete cascade`, so the database deletes all rows in the same transaction: all or nothing (`schema.test.ts`).
6. The browser signs out.

**If it stops half way:** pressing the button again is safe. Before step 5 the account is still there, at worst without Google. After it, a real session without an account (`user_not_found`) counts as done. Another open tab is signed out on its next load, because a profile without a sign-in can't be made (23503).

**What stays:** the link name for 12 months, without an owner (0015); anonymous visit counts without the host; events and sheets in the host's own Google account; the encrypted nightly copies for up to 30 days; bookings they made with other hosts. An account that never finished setup has no link name and no Profile page: the owner deletes it in Supabase on request.
