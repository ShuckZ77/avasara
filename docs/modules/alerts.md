# Alerts on the host's devices

An alert on a phone or computer the moment a guest books, moves or cancels. Web push, without a library or a paid service.

## How it works

1. **Turn on** (My Home, `components/host/AlertsCard.tsx`, `hooks/useAlerts.ts`, `lib/push.ts`): the browser asks only after the host taps. Then it registers `public/sw.js`, gets an address from its maker's push service, and `push-add` saves it in `push_devices` (migration 0015). At most 10 devices per host; the oldest goes. The "next step" card (`AlertsStep.tsx`) offers it only when `lib/next-step.ts` has nothing else and the host has a booking; it then shows the result itself.
2. **A booking changes**: `book` and `manage` call `sheets.notify` (`_shared/push-api.ts` `notifier`). The work runs after the answer, so a guest never waits. One more try after 5 seconds, only for devices whose service asked for it. Not for the host's own move or cancel in the app.
3. **The message** (`push-alert.ts`): guest's name, meeting, time in the host's zone. A guest who can't come after the time limit: "Can't come (late cancel)". Encrypted for that device (`web-push.ts`, RFC 8291) and signed with our key (RFC 8292).
4. **A tap** opens `/app/bookings?b=<id>`: the right tab, the card outlined and in focus. These are clean links; a build with `#` links opens the front page instead. Signed out by then: the host signs in and lands on that booking (not after the redirect sign-in, used only without a Google client ID).
5. **Off**: "Turn off", and every sign-out, removes this device only.

**"New"** (`lib/new-mark.ts`): beside a booking made after the newest one this device had shown. Kept per host in `localStorage`; one visit is 30 minutes. It needs no push, so it also works where alerts don't.

**Not set up yet**: without the secret `VAPID_KEY` or without 0015, `push-status` answers `key: null`. The card and the next step are not shown, and nothing is sent. In the demo there is no card either.

## What can go wrong

| Risk | Guard |
|---|---|
| Our server is pointed at another address | `pushHostAllowed`: only the browsers' own services, https, no port, no redirects |
| A new real push service is refused | Log line `{ push: 'host-refused', host }`: add the host after checking it. Firefox's host name is not promised in any page we found |
| The address of a phone leaks (it is a key to that phone) | Never logged; deleted by id, because filters land in the log of addresses. Only the server can read the table |
| A shared phone shows guests' names after sign-out | Sign-out turns alerts off first. A session that ends by itself does not; the next host who turns alerts on there takes the device over |
| The key is changed | Each device says "Alerts stopped on this device. Turn them on again." Its old address is removed from our table |
| The push service refuses us | Log line `{ push: 'refused', count }`: our key or message is wrong, not the phone |
| iPhone | Only from the Home Screen, iOS 16.4 or later. **Sign-in there and a real alert are not tested yet.** If it fails, hide the steps and say "Use a computer or Android for alerts" |

## How to test

- Unit: `web-push.test.ts` (the RFC example byte for byte), `push-api.test.ts`, `sw.test.ts`, `lib/push.test.ts`, `AlertsCard.test.tsx`, `new-mark.test.tsx`. Browser: `e2e/alerts.spec.ts` (a real service worker shows an alert).
- By hand, on Android and on an iPhone's Home Screen: turn on alerts, book from another device, tap the alert.
