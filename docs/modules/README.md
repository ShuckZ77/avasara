# Module docs

One short doc per module. Each has the same four parts so you (or any AI agent) can find things fast:

1. **How it works**: the flow in plain words, with file paths.
2. **What can go wrong**: the loopholes and failure modes we know about.
3. **Guard**: what stops each one (code, database rule, or test).
4. **How to test**: the unit tests and the manual check.

| Module | Doc | Built in |
|---|---|---|
| Booking engine (slots, rules, double-booking) | [booking-engine.md](booking-engine.md) | MVP days 3 to 6 |
| Analytics (privacy-first events, booking funnel) | [analytics.md](analytics.md) | Now (local); Supabase sink with Day 2 |
| Sign-in and Google tokens | [auth-and-tokens.md](auth-and-tokens.md) | MVP days 1 to 2 |
| Google Calendar (the Avasara calendar), Drive/Sheets calls | [google.md](google.md) | Live |
| Alerts on the host's devices, and the "New" mark | [alerts.md](alerts.md) | Jan 2027 |
| Data, tables and RLS | [data.md](data.md) | MVP day 1 onward |
| Public API and website embed | [api.md](api.md) | Dec 2026 |
| AI features | [ai.md](ai.md) | P4, P6 |
| WhatsApp, QR, link previews | [whatsapp.md](whatsapp.md) | MVP day 6 + P3 |

**Rule for agents:** when you change a module, update its doc in the same commit. If a doc and the code disagree, the code wins and the doc gets fixed.
