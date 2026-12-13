# Day 2: database, RLS, Google sign-in, token saved

**Goal:** you sign in with Google and your encrypted refresh token is stored safely.

**Read:** `docs/modules/auth-and-tokens.md`, `docs/modules/data.md`.

**Files:**
- `supabase/migrations/0001_init.sql`: `btree_gist` extension; tables `profiles`, `event_types`, `availability`, `bookings` (with the exclusion constraint), `google_tokens`; RLS on everywhere with the policies in `data.md`; trigger that creates a `profiles` row on new user.
- `scripts/check-rls.sql` + a CI step that runs it.
- `src/lib/supabase.ts`: client from `VITE_` env.
- `src/pages/Login.tsx`: "Continue with Google" with the MVP scopes, `access_type: 'offline'`, `prompt: 'consent'`.
- `supabase/functions/save-google-token/index.ts`: verifies the user's JWT, encrypts `provider_refresh_token` (AES-GCM, `TOKEN_ENCRYPTION_KEY`), upserts `google_tokens`.
- `supabase/functions/_shared/crypto.ts`, `_shared/log.ts` (JSON logs with `requestId`, no personal data), `_shared/errors.ts` (AVA codes from `docs/errors.md`).

**Rules:** the service role key never appears in `src/`. `google_tokens` has no RLS policies at all.

**Tests:** encrypt/decrypt round trip; wrong key fails.

**Done when:** `supabase db push` and `supabase functions deploy save-google-token` succeed; after sign-in, `google_tokens` holds one ciphertext row for you; `check-rls.sql` passes.

**You check:** sign in on the live site; in Supabase Table Editor the token column is unreadable gibberish; signed out, the anon key cannot read `bookings`.
