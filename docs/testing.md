# Testing

## Automated (runs in GitHub Actions on every push)
- **Unit (Vitest)** for `_shared/core`: slot engine and booking rules. Must cover:
  - Host in Asia/Kolkata, guest in America/New_York across the US DST change (March and November).
  - Buffers before/after overlapping a busy block.
  - Minimum notice and past times hidden.
  - Daily cap reached.
  - All-day busy event.
  - Event length not dividing evenly into the window.
- **End-to-end (Playwright), one test**: open a test host's page, pick the first free slot, fill the form, confirm, see the confirmation screen. Runs against a dedicated test Supabase project with a stubbed Google layer (`GOOGLE_FAKE=1` makes `_shared/google.ts` return fixed busy times and a fake event id). Never call real Google in CI.

## Manual (you, per task)
Each task file ends with "You check". Do them on a real phone at least once per day.

## Before each phase ends
- Book from Android and iPhone, in two time zones.
- Try two quick clicks on the same slot from two devices.
- Revoke Avasara in your Google account settings and confirm the "Reconnect Google" banner.
- Run Hallmark's lint on the built pages (optional, see design.md).
