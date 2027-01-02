# Security policy

## Reporting a vulnerability
Please **do not open a public issue**. Report privately through GitHub:
**Security → Report a vulnerability** on https://github.com/ShuckZ77/avasara (private vulnerability reporting).
Include what you found, how to reproduce it, and the impact. You'll get a reply within 7 days.

## Scope
- The web app (`apps/web`), the booking core (`supabase/functions/_shared/core`), the database schema and
  row-level security (`supabase/migrations`), and the CI workflow.
- Out of scope: third-party services (Google, Supabase, GitHub) themselves.

## How we keep it safe
- No secrets in the browser or in git; the browser holds only public keys.
- Row-level security on every table, with tests that run the real SQL (`supabase/migrations/schema.test.ts`).
- Guests' booking links are stored only as SHA-256 hashes.
- Analytics never carry personal data (`docs/modules/analytics.md`).
- Content-Security-Policy on production builds; fonts self-hosted (no third-party requests).
- Dependencies audited (`pnpm audit`) and updated by Dependabot; GitHub Actions pinned to commit SHAs.
- The server functions load supabase-js from npm at one exact version, the one in `pnpm-lock.yaml`. Change both together; a test compares them.
- Release keys are used only in the `release` job of `deploy.yml`, which installs none of the app's packages. The job that installs, tests and builds never gets them.
