# Backup and moving machines or AI platforms

Everything an agent needs is plain markdown in this repo; nothing depends on one AI tool or one chat.

## Three copies
1. **GitHub** (main remote): push at the end of every session.
2. **Local clone** on your computer.
3. **Backup**: a second remote (for example GitLab or a private GitHub repo) — `git remote add backup <url>` then `git push backup --all` weekly; or a dated zip of the repo in Google Drive.

Secrets are never in git. Keep a copy of your Supabase secrets and Google OAuth client details in a password manager.

## Moving to a new machine or AI platform
1. `git clone` the repo; `pnpm install`.
2. Create `apps/web/.env.local` from `.env.example`.
3. Open your agent in the repo and say: "Read AGENTS.md and docs/progress.md, then summarise where we are in 5 lines." Check the summary against the Handoff block.
4. Continue with the next task file.

## If the agent's tool has its own memory file
Point it at AGENTS.md (pointer files exist for Claude Code, Gemini, Copilot). Do not keep project facts only in a tool's private memory; put them in `docs/decisions.md` or `docs/progress.md`.
