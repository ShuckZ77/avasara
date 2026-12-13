# Day 1: app shell, Dawn look, live on GitHub Pages

**Goal:** a styled empty app is live at `https://<github-name>.github.io/avasara/`.

**Read:** `docs/design.md` (tokens and type only).

**Files:**
- Scaffold with Vite: React + TypeScript. Add Tailwind and shadcn/ui (Button, Card, Input, Dialog, Toast).
- `vite.config.ts`: `base: '/avasara/'`.
- `src/styles/tokens.css`: Dawn colours as CSS variables, light and dark, from `docs/design.md`.
- `src/main.tsx` with `HashRouter`; routes `/` (landing placeholder), `/login`, `/app` (empty dashboard), `/u/:handle` (empty booking page), `*` (404).
- Fonts: Fraunces (headings) and Instrument Sans (body) from Google Fonts.
- `.github/workflows/deploy.yml`: build with `pnpm build` and deploy to Pages on push to `main`, using the two `VITE_` secrets.
- `vitest` set up with one passing sample test; `pnpm test` script.

**Rules:** HashRouter, because Pages has no server rewrites. No other libraries.

**Tests:** sample test runs green in CI.

**Done when:** the deploy workflow is green and the live URL shows the landing placeholder in Dawn colours, in light and dark mode.

**You check:** open the live URL on your phone; switch phone to dark mode; visit `#/nothing` and see the 404.
