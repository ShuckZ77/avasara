# Day 0: accounts and keys (you do this, about 2 hours)

An AI agent cannot click through these consoles for you. Do them once, in order, and tick each box. Never paste secrets into chat with an AI; put them only where each step says.

## 1. GitHub
- [ ] Check the name is free: open `https://github.com/avasara`. If taken, pick another (e.g. `avasara-app`) and replace `avasara` in `README.md`, `vite.config.ts` (`base`) and this file.
- [ ] Create a public repo `avasara`, MIT license, and push this build pack as the first commit.
- [ ] Settings → Pages → Source: **GitHub Actions**.
- [ ] Settings → Secrets and variables → Actions → **Variables** (public values, not secrets): `VITE_DATA_STORE=supabase`, `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY` (from step 2). Unset = the live site stays the local demo.

## 2. Supabase (free tier)
- [ ] Create a project at supabase.com (region near your users, e.g. Mumbai `ap-south-1`). Save the database password in your password manager.
- [ ] Project Settings → API: copy the **Project URL** and **anon public key** into your local `.env` (copy `.env.example`). Do **not** copy the service role key anywhere except Supabase function secrets.
- [ ] Note your project ref (the `xxxx` in `https://xxxx.supabase.co`).
- [ ] Install the CLI and log in: `npm i -g supabase` then `supabase login`, then `supabase link --project-ref <ref>`.

## 3. Google Cloud
- [ ] Create a project at console.cloud.google.com named `avasara-dev`.
- [ ] APIs & Services → Library: enable **Google Calendar API**, **Google Drive API** and **Google Sheets API**. (No Gmail API: not used since 30 Dec 2026.)
- [ ] OAuth consent screen (Google Auth Platform): User type **External**, app name Avasara, your support email, publishing status **Testing**. Add yourself and up to a few friends as **test users**.
- [ ] Data access / scopes: add `openid`, `email`, `profile`, `.../auth/calendar.freebusy`, `.../auth/calendar.app.created`, `.../auth/drive.file`. All non-sensitive, so no Google review is needed.
- [ ] Clients → Create **OAuth client ID** → type **Web application**.
  - Authorized JavaScript origins: `http://localhost:5173` and `https://shuckz77.github.io`
  - Authorized redirect URI: `https://<project-ref>.supabase.co/auth/v1/callback`
- [ ] Copy the **Client ID** and **Client secret**.

Note: while the app is in Testing, Google refresh tokens expire after 7 days, so you will re-sign-in weekly during the showcase. That's expected. Verification comes in P7.

## 4. Connect Google to Supabase
- [ ] Supabase → Authentication → Sign In / Providers → Google: turn on, paste Client ID and secret.
- [ ] Authentication → URL Configuration: Site URL `https://shuckz77.github.io/avasara/`; add redirect URLs `http://localhost:5173/**` and `https://shuckz77.github.io/avasara/**`.

## 5. Function secrets
Generate an encryption key: `openssl rand -base64 32`. Then:

```bash
supabase secrets set GOOGLE_CLIENT_ID=... GOOGLE_CLIENT_SECRET=... \
  TOKEN_ENCRYPTION_KEY=... APP_URL=https://shuckz77.github.io/avasara
```

Phone alerts (optional): run `node scripts/make-push-key.mjs` once and paste the line it prints as the secret `VAPID_KEY` (Supabase → Edge Functions → Secrets), nowhere else. Without it the alerts card is not shown.

## 6. Coding agent
- [ ] Install your agent (Claude Code, Codex, Gemini CLI or Copilot). It reads `AGENTS.md` (Claude Code reads it through `CLAUDE.md`).
- [ ] Install Node 20+ and pnpm: `npm i -g pnpm`.

## Done when
- `.env` has the two `VITE_` values, Supabase secrets are set, and `supabase link` works.
- Tick Day 0 in `docs/progress.md`, then give your agent `docs/tasks/day-01.md`.
