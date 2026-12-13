# Day 6: bookings list, WhatsApp share, debug panel

**Goal:** the host sees and manages bookings, shares the link on WhatsApp, and can see *why* things happen.

**Read:** `docs/modules/whatsapp.md`, `docs/debugging.md`, `docs/errors.md`.

**Files:**
- `src/pages/app/Bookings.tsx`: Upcoming / Past tabs, cancel action, empty state.
- `src/components/ShareButtons.tsx`: Copy link, WhatsApp share (`https://wa.me/?text=`), native share sheet on phones.
- `src/components/DebugPanel.tsx`: opens in dev or with `?debug=1` for the signed-in owner; tabs Requests (last 20 calls, requestId, ms, AVA code), Slots (hidden slots with reasons), Google (status, scopes, last error), Env (build, project ref, never keys).
- `src/lib/api.ts`: every function call sends an `x-request-id` header and records the call for the panel.

**Rules:** the panel never shows tokens, keys or other people's data. Error toasts show the AVA code and a plain message.

**Tests:** WhatsApp link builder encodes emoji, Hindi and `&`.

**Done when:** you can cancel from the list; the WhatsApp button opens WhatsApp with the text ready; `?debug=1` shows why 11:00 is hidden.

**You check:** on your phone, share to yourself on WhatsApp and open the link.
