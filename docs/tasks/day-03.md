# Day 3: host setup (handle, hours, first event type)

**Goal:** after first sign-in, a 3-step setup gives the host a booking link.

**Read:** `docs/design.md` (layout, states, motion), `docs/modules/data.md`.

**Files:**
- `src/pages/app/Onboarding.tsx`: step 1 handle (check free + reserved list `core/handles.ts`), step 2 time zone (auto-detected, editable) and weekly hours (default Mon to Fri 9:00 to 17:00), step 3 first event type (title, 15/30/45/60 min).
- `src/pages/app/Dashboard.tsx`: shows "Your link" with Copy, and event type cards.
- `src/pages/app/EventTypeForm.tsx`: title, slug, duration, buffer before/after, minimum notice, booking window, daily cap, active toggle.
- `supabase/functions/_shared/core/handles.ts` (+ test).

**Rules:** all writes through the Supabase client under RLS; no Edge Function needed today. Empty, loading and error states for each screen.

**Tests:** handle rules (lowercase, 3 to 30 chars, letters/numbers/dash, not reserved).

**Done when:** a new account goes from sign-in to a copyable link in under a minute; edits save and reload correctly.

**You check:** create two event types, deactivate one, refresh, values persist.
