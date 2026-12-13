# Sign-in and Google tokens

## How it works

1. Host clicks **Continue with Google**. The app calls Supabase `signInWithOAuth({ provider: 'google', options: { scopes, queryParams: { access_type: 'offline', prompt: 'consent' } } })`.
2. MVP scopes: `openid email profile` + `https://www.googleapis.com/auth/calendar.freebusy` + `https://www.googleapis.com/auth/calendar.events.owned`. P1 adds `gmail.send`, P2 adds `drive.file`. Ask for new scopes only when the host turns on that feature (incremental consent).
3. Google redirects to `https://<project-ref>.supabase.co/auth/v1/callback`, then back to the app.
4. **Supabase does not store or refresh Google's tokens for you.** Right after sign-in, the browser sends the session's `provider_refresh_token` once to the `save-google-token` Edge Function over HTTPS.
5. `save-google-token` encrypts it (AES-GCM, key in the `TOKEN_ENCRYPTION_KEY` secret) and stores it in `google_tokens`, a table only the service role can read.
6. When a function needs Google, it decrypts the refresh token, gets a fresh access token from `https://oauth2.googleapis.com/token`, and caches it in memory for that request only.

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

- `prompt: 'consent'` + `access_type: 'offline'` on sign-in so Google always returns a refresh token.
- `google_tokens` has RLS on with **no** policies, so only the service role (Edge Functions) can read it. Never select it from the browser.
- Logs never include tokens, codes, or emails (rule 9 in AGENTS.md). Use the `requestId` instead.
- On `invalid_grant`, set `google_tokens.status = 'broken'`, log AVA-1003, hide their booking page slots, and show a "Reconnect Google" banner.
- Testing-mode 7-day expiry is expected during the showcase. Note it in the demo and submit for verification in P7.
- Ask for each scope only when its feature is switched on.

## How to test

- Unit: encrypt then decrypt returns the same value; a wrong key fails.
- Manual: sign in, check `google_tokens` has one row with ciphertext (not a readable token); revoke at myaccount.google.com/permissions, load the booking page, confirm the reconnect banner and AVA-1003 in the debug panel.
