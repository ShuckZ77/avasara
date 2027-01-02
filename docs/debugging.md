# Debugging

## Three tools
1. **Debug panel** (built on day 6). Shown when `import.meta.env.DEV` is true, or when the signed-in host opens any page with `?debug=1` (own account only). Tabs:
   - *Requests*: each edge-function call — name, status, ms, requestId, AVA code.
   - *Slots*: for the day shown, every candidate slot with the reason it was kept or dropped (`outside_hours`, `google_busy`, `buffer`, `min_notice`, `daily_cap`, `booked`).
   - *Google*: token status, granted scopes, last Google call result.
   - *Env*: app version (git commit), Supabase project ref, time zone of browser vs host.
2. **Logs**. Edge functions log one JSON line per step: `{ ts, requestId, fn, step, ms, ok, code? }`. Never tokens, full emails or phones (mask: `p***@gmail.com`). View: Supabase dashboard → Edge Functions → Logs, filter by requestId.
3. **Error codes**. See `errors.md`. The requestId ties the UI, the logs and a bug report together.

## Common problems
| Symptom | Likely cause | Check |
| --- | --- | --- |
| A slot is missing | Google busy, buffer, notice, cap | Debug panel → Slots → reason |
| Times are off by hours | Time zone conversion | Compare browser tz vs host tz in Env; core tests for that zone |
| "Reconnect Google" after a week | Google testing-mode refresh tokens can expire; or host revoked | `google_tokens.status`; OAuth consent screen publishing status |
| A booking is missing in Google Calendar | Google failed and the background tries did too | Function log `calendar: create`, then `background: calendar-create`; `bookings.google_event_id` is empty. Moving the booking makes the event |
| Every host loses the calendar at once | Our Google client secret is wrong or expired | `/health` shows `googleSetup: wrong`; log `our-app-secret-refused`. Fix `GOOGLE_CLIENT_SECRET` in Supabase; nobody reconnects |
| Every host is asked to reconnect after we changed `GOOGLE_CLIENT_ID` | Google's answer is `unauthorized_client`: saved access belongs to the old client ID | Put the old ID back, or hosts reconnect once |
| Guest got no invite | `sendUpdates` not `all`, or guest email typo | Function log step `calendar.insert` |
| Works locally, blank page on GitHub Pages | Vite `base` not `/avasara/`, or BrowserRouter used | `vite.config.ts`, use HashRouter |
| Sign-in loops back | Redirect URL not allowed | Supabase Auth → URL configuration; Google OAuth redirect URI = Supabase callback |
| A shared link shows no name in its preview | The function didn't run or our server was slow | `curl -sI https://bookavasara.pages.dev/u/<name>` should show `x-avasara-page: function`. Pages are fine either way |
| A release stops at "Check the site on a test address" | The new site is broken on Cloudflare; nothing went live | Open https://check.bookavasara.pages.dev and read the step's log |
| Guests meet errors we don't see | | In `events`: `page_failed` by `path` and `code` |
| Functions 401 | Missing `Authorization` header or wrong anon key | Network tab |

## Undo a bad release
The site (Cloudflare) and the server functions (Supabase) go live together, minutes after a push to main. Undo both, unless you are sure only one is wrong.

1. **Normal way, about 5 minutes: take the commit back.** `git revert <commit>` (several: `git revert <oldest>^..<newest>`), then push. Every test runs, then the old code goes live again, site and functions. If a deploy is already running, yours waits for it; don't stop it halfway.
2. **Guests are stuck right now: put the old site back first.** Cloudflare dashboard, Workers & Pages, `bookavasara`, Deployments, the three dots next to a good earlier one, "Rollback to this deployment" ([docs](https://developers.cloudflare.com/pages/configuration/rollbacks/)). Takes seconds, but changes ONLY the site. Then do step 1, or the next push brings the fault back.
3. **Only the functions are wrong and the tests can't run:** check out the last good commit and deploy them by hand with the command in AGENTS.md ("Functions"). Then do step 1.
4. **Check:** `/functions/v1/health` says `"ok":true`, open your booking page, and run "Health check" under GitHub Actions.

**Database steps are not undone by any of this.** Migrations are pasted by hand and stay. Ours mostly add things, and old code ignores what it doesn't know, so usually leave them. Never delete a column or table in a hurry: write a new migration that puts it right, and take a backup first (`backup.md`). If a migration REMOVED something (0014 and 0015 did), code from before it may fail: fix forward instead of going back past it. After 0015, a site from before Jan 2027 can't check link names: new hosts get stuck on the first step of setup.

**Functions from before "Zoom" and "Microsoft Teams" were place names** (Jan 2027) would add a Google Meet link to those meetings and leave out the host's own. Fix forward there too.

## Asking an agent to debug (token-light)
Paste: the AVA code, requestId, the 5–10 log lines for that requestId, the expected vs actual result, and the file you suspect. Ask for a hypothesis list first, then the fix.
