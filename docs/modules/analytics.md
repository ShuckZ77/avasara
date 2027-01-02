# Analytics (product events)

Own, privacy-first event tracking. No third-party scripts, no cookies, no personal data. Code: `apps/web/src/lib/analytics.ts`. Funnel view: `#/stats`.

## Questions we need to answer
1. **Do guests finish booking?** Booking funnel: opened → picked a time → entered details → booked. Where do they drop off?
2. **Does the landing page explain the product?** Share of visitors who try the demo card or open a booking page.
3. **Do hosts get to a working link?** Sign-in → setup completed → link shared (activation).
4. **Do our design choices help?** For example: are Afternoon/Evening tabs used, how often guests change time zone, how many hit form errors.

North-star (after launch, needs real accounts): completed bookings per active host per week.

## Rules
- **Never** send names, emails, phone numbers, notes or exact booking times. Allowed: event name, page, step, coarse context (screen width bucket, time zone, theme), counts, and booleans.
- Respect `navigator.doNotTrack === '1'` and Global Privacy Control (`navigator.globalPrivacyControl`): record nothing.
- One random session id per browser tab (`sessionStorage`), never linked to a person.
- Event names are `object_action`, past tense, lower snake case. Add new events to this table in the same change.

## Event dictionary
| Event | When | Properties |
| --- | --- | --- |
| `page_viewed` | Any route change | `path` (route pattern, e.g. `/u/:handle`) |
| `cta_clicked` | Landing buttons | `cta`: `get_link` · `see_booking_page` · `how_it_works` |
| `demo_booked` | Landing demo card booked | (none) |
| `booking_page_opened` | Guest opens a booking page | `host_known`: boolean · `src`: the link's `?src=` tag (`whatsapp`, `qr`, `bio`, `email`, `maps`, `website`) |
| `event_type_selected` | Guest picks a meeting | `duration_min` |
| `time_picked` | Guest picks a time | `part`: Morning/Afternoon/Evening · `days_ahead` |
| `details_started` | Guest presses Continue | (none) |
| `details_invalid` | Submit with errors | `fields`: list of field names with errors. `question` stands for the host's own questions; their words and the answers are never sent |
| `booking_completed` | Confirmation shown | `duration_min` · `days_ahead` · `tz_differs`: boolean |
| `timezone_changed` | Guest picks a new zone | (none; the zone itself is not sent) |
| `part_of_day_switched` | Guest switches tab | `part` |
| `theme_changed` | Light/Dark/System chosen | `theme` |
| `host_signed_in` | Host signs in | `new_host`: boolean · `src`: where they came from, one fixed word (`lib/source.ts`, `hostSource`) |
| `setup_completed` | The link is created, step 3 of setup (activation); connecting Google comes after it | `days_per_week` (days, not time ranges) · `duration_min` · `src` as above |
| `page_failed` | A page crashed, could not load, or a booking's answer was lost | `path`: route pattern · `code`: an AVA code or `crash`. Never the message: it can hold a link or a name |
| `link_shared` | Host copies, shares or opens their link | `via`: `copy` · `whatsapp` · `open` |
| `guest_rescheduled` | Guest moves their booking via the manage link | `days_moved` (whole days, signed) |
| `guest_cancelled` | Guest cancels via the manage link, or says "I can't come" on "Still coming?" | (none) |

Every event also carries: `ts` (ISO time), `session` (random id), `width` (`phone` < 640 ≤ `tablet` < 1024 ≤ `desktop`).

## Where events go
- **This browser:** the last 500 events in `localStorage` (`avasara-events`); `/stats` reads them. In development they are also printed to the console.
- **Our server (cloud builds):** `lib/analytics-remote.ts` sends one batch when the page is left (`sendBeacon`) to the `track` function (`_shared/track-api.ts`), which checks names and properties again (`core/events.ts`, shared list; a list of values only for `fields`), applies a per-address limit (120 in 10 minutes, 300 a day) and saves through `add_events()`. Server time, host from the link name. Deleted after 13 months. A signed-in host's own visits to booking pages are not sent.
- **Bookings made by the host** ("Book next") have the source `host`, shown as "Booked by you". They don't count in "Visits that book": nobody visited for them.
- **Did people come?** on the Insights page: the host's own Came and Didn't come marks of the last 8 weeks, from their bookings (0016). No event is recorded. A rate only from 10 marks.
- **Host's Insights page** (`/app/insights`, `lib/insights.ts`): visits from `my_page_views()` (counts only), everything else from the host's own bookings. Shows "Counting since" and no conversion rate until a full week is counted.

## What can go wrong
| Risk | Guard |
| --- | --- |
| The source of a host names a person | `hostSource` keeps a fixed word for known sites and our own `?src=` tags (also `booking_page`, the footer of a booking page), else `other`; never the address they came from |
| Personal data slips into an event | `track()` accepts only the typed properties above; unit test rejects unknown keys |
| Events double-count (React strict mode, re-renders) | Track in event handlers, not in render; page views fire once per route change |
| Ad blockers drop events | Same-origin storage now; own endpoint later (no third-party domain) |
| Numbers read as truth from one browser | `#/stats` labels itself "this browser only" until server data exists |
