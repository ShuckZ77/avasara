# Avasara

**Your booking link that lives in your own Google, works on WhatsApp, and lets AI assistants book you.**

*Avasara* (Sanskrit: "the right moment") is a free, open-source alternative to Calendly for coaches, counsellors, advisors, tutors, consultants and creators who sell their time one-to-one.

| Your data in your Google | WhatsApp-first | AI can book you |
| --- | --- | --- |
| Every booking lands in your Google Calendar, and (from P2) a Sheet and Drive folder you own. Leave any time with all your data. | Share your link, times and reminders on WhatsApp in one tap. No Meta approval needed. | Claude, ChatGPT and other assistants can find a time and book you (P6), with the guest confirming by email. |

**Open source, MIT.** Run it free on GitHub Pages + Supabase, or (from P8) with Docker on your own server.

> Status: in development. See `docs/progress.md`.

## Try it
- Hosted showcase: https://shuckz77.github.io/avasara/
- Self-host: `docs/setup/` (Docker guide arrives in P8)

## Run it locally
Needs Node 20+ and pnpm (`npm i -g pnpm`).

```bash
pnpm install
pnpm dev     # http://localhost:5173/avasara/
pnpm test    # unit tests (Vitest)
pnpm build   # production build in apps/web/dist
```

## For contributors and AI agents
Start with `AGENTS.md`, then `docs/README.md`.

## License
MIT
