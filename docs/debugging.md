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
| Guest got no invite | `sendUpdates` not `all`, or guest email typo | Function log step `calendar.insert` |
| Works locally, blank page on GitHub Pages | Vite `base` not `/avasara/`, or BrowserRouter used | `vite.config.ts`, use HashRouter |
| Sign-in loops back | Redirect URL not allowed | Supabase Auth → URL configuration; Google OAuth redirect URI = Supabase callback |
| Functions 401 | Missing `Authorization` header or wrong anon key | Network tab |

## Asking an agent to debug (token-light)
Paste: the AVA code, requestId, the 5–10 log lines for that requestId, the expected vs actual result, and the file you suspect. Ask for a hypothesis list first, then the fix.
