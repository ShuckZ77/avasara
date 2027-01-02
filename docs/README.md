# Docs index — what to read, when

Keep every doc short. Agents read only what their task links.

| Read this | When |
| --- | --- |
| `../AGENTS.md` | Always, first |
| `progress.md` | Always, second: where we are + handoff |
| `tasks/<task>.md` | The one task you are doing |
| `prd.md` | Product questions: who, what, why (short, read this first) |
| `prd-full.md` | Full PRD: phases, screens, API, design, sources (read only when needed) |
| `prd-deep-dive.md` | Research: competitors, AI, WhatsApp, Google sign-in, UI/UX |
| `architecture.md` | Where code lives, how requests flow |
| `decisions.md` | Before changing anything already decided |
| `modules/<module>.md` | Before changing that module (index: `modules/README.md`, incl. analytics) |
| `design.md` | Any UI work |
| `design-board.html` | Visual reference from the kit (tokens v1.1; colours and fonts now superseded by `design.md` v1.2) |
| `database-changes.md` | Before running or writing a migration: how SQL changes work, in plain words |
| `owner-numbers.sql` | Weekly sign-ups, visits and bookings across all hosts (paste into Supabase) |
| `owner-details.sql` | Which pages fail and where new hosts come from (paste into Supabase) |
| `errors.md` | Adding or handling an error |
| `debugging.md` | Something is broken |
| `testing.md` | Writing or running tests |
| `setup/day-0-accounts.md` | First-time setup (human) |
| `backup.md` | Moving machines or AI platforms |

## Keeping docs fresh
- The agent updates docs in the same change as the code (see AGENTS.md "Definition of done").
- At the end of each phase, the human asks one agent: "Review docs/ against the code; list anything stale; fix it in one commit."
- The readable overview (Claude Doc "Avasara PRD") is refreshed from these files at each phase; the repo is the source of truth.
