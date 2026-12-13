# Deep dive: research for building Avasara

> Deep dive tab of the PRD, exported 4 Dec 2026. Diagrams are in the PDF copy and the Claude Doc. `docs/design.md` holds the final design tokens.

What to build, what it depends on, and how it should feel, checked against vendor docs in December 2026.

## How Avasara differs

Free schedulers already exist, so price alone won't win. Avasara's edge is the combination nobody else offers: open source you can self-host, bookings stored in the host's own Google Sheet and Drive, WhatsApp-first sharing, and AI assistants that can book you.

| Tool | Free plan | Paid | Open source / self-host | Where it is stronger than us |
| --- | --- | --- | --- | --- |
| Calendly | One scheduling link, one calendar, Calendly branding | Per seat, monthly | No | Integrations, teams, polish, brand trust |
| Cal.com | Free for individuals | Teams and orgs per user | Code moved to closed source in April 2026; the open Cal.diy fork is for personal, non-production use | Features, teams, routing |
| zcal | Free forever: unlimited invite types, polls, calendar sync, video links | Up to about $7 | No | Meeting polls, mature product |
| TidyCal | 1 calendar, 1% fee on Stripe bookings | $12 a month or $29 lifetime (AppSumo) | No | One-time price, paid bookings now |
| SavvyCal | One link, one calendar | $12 to $40 a month | No | Guest overlays own calendar, design |
| Google Calendar booking pages | One booking page on a free account | Google Workspace or Google One premium | No | Already inside Google, zero setup |
| **Avasara** | Unlimited event types, no paywalled basics | Cloud Pro about $5 (later) | **Yes, MIT** | Your data in your Google, WhatsApp-first, AI agents can book, Hindi, self-host |

**Our honest gaps at launch:** no payments until v2, no teams until v2, fewer integrations, and no Google verification badge until approved. Lead the README with what we do that they don't, not with features they already have.

**Five differentiators to lead with**

1. **Your bookings in your own Google.** Every booking lands in a Sheet and Drive folder you own; leave any time with all your data.
2. **WhatsApp-first.** Share links, times and confirmations on WhatsApp in one tap; India and other WhatsApp-heavy markets first.
3. **Bookable by AI assistants.** Claude or ChatGPT can find a time and book you through MCP, with the guest confirming by email.
4. **Open source and self-hostable.** MIT licence; run it on GitHub Pages + Supabase for free, or Docker on your own server.
5. **Made for 1:1 professionals.** Intake forms, buffers, daily caps and reschedule links tuned for coaches, counsellors and advisors.

**README and home page headline (chosen 2026-12-04: lead with all three).** "Your booking link that lives in your own Google, works on WhatsApp, and lets AI assistants book you." Below it, three short columns in that order: Your data in your Google · WhatsApp-first · AI can book you, then "Open source, MIT" with the GitHub star button.

## AI features worth building

Eight AI features pass a simple test: one model call, a small JSON answer checked against a schema, no vector database, and the app still works if the call fails. They all run on a free Groq or Gemini key during testing.

| Feature | Who | What it does | Why it's useful | Phase |
| --- | --- | --- | --- | --- |
| Paste-to-propose | Host | "Tue or Wed after 3, 45 min" becomes a one-guest link with those slots | Replaces the back-and-forth message | P4 |
| Ask-to-book | Guest | "Next week evening, I'm in Dubai" jumps the picker to matching times | Faster booking on a phone | P4 |
| Event setup writer | Host | From "I'm a career coach, 45-min first session": title, description, 3 intake questions | New hosts finish setup in a minute | P4 |
| Reply drafts | Host | Polite WhatsApp or email text to decline, reschedule or follow up | Saves awkward writing | P4 |
| Translate my page | Host | Host's own text into Hindi (or back), shown for approval | Reach guests in their language | P4 |
| Intake summary | Host | One-line summary and a tag (new, returning, urgent) per booking, also written to the Sheet | Scan the day in seconds | v1.5 |
| Meeting brief | Host | Email 10 minutes before: who, what they asked, past meetings | Walk in prepared | v1.5 |
| Weekly digest | Host | Plain counts from the database, AI writes 3 short lines | Know what fills and what doesn't | v1.5 |

**How every AI feature is wired (same pattern each time):**

1. One function in the core package: `ai.run(task, input)`, with a fixed prompt and a JSON schema per task.
2. A provider setting: Groq (OpenAI-compatible API) or Gemini, using the host's own key.
3. The answer is validated against the schema; if it fails, show the normal manual screen instead.
4. Times and availability always come from the booking engine, never from the model.
5. The host sees and approves AI text before guests see it.

**Not worth building now:** a general WhatsApp chatbot (Meta bans general-purpose AI chatbots on its Business API from January 2026), auto-negotiating times by reading email (needs Google's restricted inbox permission), no-show prediction (needs months of data), and voice booking (more cost and testing than value at this stage).

**Agent booking via MCP** costs you no tokens at all: the guest's own assistant does the thinking and calls our API.

## WhatsApp: approval-free first

Six WhatsApp features need no Meta approval, no API and no cost, because they open WhatsApp on the person's own phone with the text already typed. Automatic messages sent by Avasara itself need Meta's WhatsApp Business Platform, so they wait for v1.5.

**No approval needed (MVP to P3)**

| Feature | How it works | Phase |
| --- | --- | --- |
| Share my link | `wa.me/?text=` opens WhatsApp with "Book a time with me: link" and the host picks the contact | MVP |
| One-tap reminder | Each booking has a WhatsApp button: `wa.me/<guest number>?text=` opens a chat with the reminder pre-written; the host presses send from their own WhatsApp | P1 |
| Message the host | Guest page button opens a chat with the host's number | P1 |
| Rich link preview | Open Graph tags make the booking link show a card with photo and title inside WhatsApp chats | P3 (per-host cards need the Docker or cloud server; GitHub Pages shows one generic card) |
| QR code | Avasara draws a QR of the booking link for posters, visiting cards and Instagram stories | P3 |
| WhatsApp Business app tips | Guide hosts to put the link in their free WhatsApp Business profile, quick replies and away message | P3 (docs only) |

**Needs Meta's WhatsApp Business Platform (v1.5 and later)**

| Feature | What Meta requires | Cost |
| --- | --- | --- |
| Automatic confirmations and reminders from the host's number | Meta developer account, a Meta business portfolio, a WhatsApp Business Account and phone number, a permanent system-user token, and pre-approved utility message templates | Charged per template message |
| Free-form replies | Allowed only inside the 24-hour window after the guest messages first | Service replies in the window |
| Many hosts connecting their own numbers | Avasara must become a Meta Tech Provider and pass app review, then use Embedded Signup | Same per-message pricing for each host |
| Booking bot in WhatsApp | All of the above; task-specific booking bots are allowed, general AI chatbots are not | Per message |
| Official short links and QR codes for the business number | A WhatsApp Business Platform number; created in Business Manager or by API; prefilled text up to 140 characters; no analytics | Free |

**Recommendation.** Ship the six approval-free features first; they cover most of the value for a solo coach. Start the Meta business verification paperwork in parallel during P7, so v1.5 isn't blocked by waiting.

## Google sign-in, scopes and tokens

The host signs in once with Google, approves two calendar permissions, and never sees a key or token. Secrets stay in Supabase; the browser only holds public values.

_(Diagram: Google sign-in as the host sees it · 3 screens. See the PDF or the Claude Doc.)_

**The flow, step by step (showcase)**

1. The host taps **Continue with Google**. The app calls Supabase Auth's Google sign-in with the two calendar scopes plus `access_type=offline` and `prompt=consent`, which Google needs before it returns a refresh token.
2. Google shows its consent screen with Avasara's name, logo, privacy and terms links, and the two permissions. Until Google verifies the app, an "unverified app" warning screen comes first and only test users can continue.
3. Google returns to Supabase, which creates the host's session. The app immediately sends the Google refresh token to the `save-google-token` edge function, which encrypts it and stores it in a private table the browser cannot read.
4. Later, when a guest opens the booking page, the `slots` function uses the token to ask Google for free/busy times; the `book` function uses it to create the event with a Meet link and invite the guest.
5. If the host removes access in their Google account, the next call fails; Avasara marks the connection broken and shows a "Reconnect Google" banner.

**Scopes (narrowest that work)**

| Scope | What Google tells the host | Used for | Phase |
| --- | --- | --- | --- |
| openid, email, profile | Name, email, photo | Sign-in | MVP |
| `calendar.freebusy` | View your availability in your calendars | Hide busy times | MVP |
| `calendar.events.owned` | See, create, change and delete events on calendars you own | Create, move and cancel bookings | MVP |
| `gmail.send` | Send email on your behalf | Branded confirmations and reminders | P1 |
| `drive.file` | Only files this app creates | Bookings Sheet and email copies | P2 |

Asking for new scopes only when a feature needs them (incremental consent) keeps the first screen short. Calendar API use is free on Google's standard tier: 10,000 requests a minute per project and 600 per user.

**Keys and secrets: where each lives**

| Item | Where it lives | Safe to be public? |
| --- | --- | --- |
| Google OAuth client ID | Supabase Auth settings and the app's config | Yes |
| Google OAuth client secret | Supabase Auth Google provider settings only | No, never in GitHub |
| Supabase project URL and anon key | Built into the front end | Yes, because every table has row-level security |
| Supabase service-role key | Edge function secrets only | No, never in the browser or GitHub |
| Host's Google refresh token | Private table, encrypted with a key kept in function secrets | No; only edge functions read it |
| Host's AI key (P4) | Same as the refresh token | No |

**Watch item.** Google's quota page says that from February 2027, external AI agents calling Google Workspace data must use Google's own Workspace MCP servers or CLI. Avasara's AI never calls Google directly (the booking engine does), but re-check this rule before building P6.

## UI/UX in depth

Calm, warm and quick: cream paper, dark ink, one saffron action per screen, and motion that only confirms what you just did. The rules below are specific enough to hand to a coding agent as-is.

### Colour rules

| Rule | Detail |
| --- | --- |
| Proportions | About 70% paper and surface, 20% ink text, under 10% saffron |
| One accent per screen | Saffron marks the single main action, the selected slot and the focus ring |
| Rose is rare | Only in the logo; destructive actions like Cancel booking use the darker danger colour #B8325F so text passes contrast |
| Status colours | Green = confirmed; amber = waiting (agent bookings, unconfirmed email); rose = error |
| Host accent | Replaces saffron on that host's guest pages; Avasara darkens it automatically if text contrast falls under 4.5:1 |
| Dark mode | Every token has a dark value (see Visual design on the main tab); follows the device setting |

**Component states:** default; hover (surface 4% darker); pressed (scale 0.98); focus (2 px saffron-ink #C2410C ring, 2 px gap); selected slot (saffron fill, 2 px ink border, ink text); disabled (40% opacity, no pointer).

### Motion rules

| Moment | Motion | Time |
| --- | --- | --- |
| Tap a button | Scales to 98% and back | 100 ms |
| Pick a time slot | Fill fades in | 150 ms |
| Change day | Times cross-fade with an 8 px slide | 200 ms |
| Next step (time to details) | Slide 16 px and fade | 220 ms |
| Booking confirmed | Check mark draws itself once | 400 ms |
| Toast | Slides up, hides after 4 seconds | 200 ms |
| Dialog | Fades and grows from 98% | 180 ms |
| Loading | Grey placeholder blocks with a soft pulse, never spinners on the booking page | 1.2 s loop |

Enter with ease-out, exit faster with ease-in. Animate only opacity and position, never layout. When the device asks for reduced motion, slides are removed and fades drop to 100 ms. No confetti, parallax, scroll-triggered effects or auto-playing hero animation. Build with CSS transitions and Tailwind; add the small Motion library only for step transitions and the check mark.

### Every page and what it does

| Area | Page | Functions |
| --- | --- | --- |
| Public | Home | Plain one-line claim, product screenshot, "Sign in with Google", GitHub star count |
| Public | Docs | Self-host guides, API reference, FAQ |
| Public | Privacy policy, Terms | Required for Google verification |
| Guest | Host page | Photo, bio, event list, social links (link-in-bio) |
| Guest | Pick a time | Day strip or month, time grid, time zone switcher, ask-to-book box (P4) |
| Guest | Details | Host's custom form, WhatsApp opt-in, consent |
| Guest | Confirmed | Summary, add to calendar, share on WhatsApp, manage link |
| Guest | Manage booking | Reschedule or cancel with reason, using a private link |
| Guest | Confirm agent booking | One tap to confirm a booking an AI assistant made |
| Guest | Embed | The picker inside another website |
| Host | Onboarding | Google sign-in, choose link, set hours, share; 3 steps |
| Host | Home | Today, share link, week summary, paste-to-propose (P4) |
| Host | Event types | List, duplicate, pause; editor tabs: Basics, Availability, Form, Notifications, Share |
| Host | Availability | Weekly hours, date overrides, holidays, buffers, daily cap |
| Host | Bookings | Upcoming, past, cancelled; filter by event and source; detail drawer with WhatsApp button |
| Host | Integrations | Google status and reconnect, Sheet and Drive (P2), WhatsApp, AI key (P4), API keys and webhooks (P5) |
| Host | Profile and brand | Photo, bio, accent colour, language |
| Host | Activity | Every change, including AI and agent actions |
| Host | Account | Export all data, delete account, sign out |
| Admin | Settings, Users, Health | Instance name, sign-up on or off, user list, job queue, Google errors (Docker and cloud only) |
| System | Not found, Paused, Google disconnected | Friendly message and the one action that fixes it |

The form builder is the most complex host screen, so here is its layout:

_(Diagram: Event type editor, Form tab · field list and live preview. See the PDF or the Claude Doc.)_

Rows drag to reorder, the toggle sets required, and the preview on the right updates as you type. On a phone the preview moves to a "Preview" button.

## Sources

- [Calendly free plan (Cal.com blog)](https://cal.com/blog/is-calendly-free)
- [zcal pricing (G2)](https://www.g2.com/products/zcal/pricing)
- [What is TidyCal](https://help.tidycal.com/article/153-what-is-tidycal)
- [SavvyCal pricing (Zeeg blog)](https://zeeg.me/en/blog/post/savvycal-pricing)
- [WhatsApp click to chat](https://faq.whatsapp.com/5913398998672934/)
- [WhatsApp Cloud API: get started](https://developers.facebook.com/documentation/business-messaging/whatsapp/get-started)
- [WhatsApp QR codes and short links](https://developers.facebook.com/documentation/business-messaging/whatsapp/qr-codes)
- [Google Calendar API scopes](https://developers.google.com/workspace/calendar/api/auth)
- [Google Calendar API quotas](https://developers.google.com/workspace/calendar/api/guides/quotas)
- [Supabase: Sign in with Google](https://supabase.com/docs/guides/auth/social-login/auth-google)

Competitor prices come partly from third-party pages; check each vendor's own pricing page before quoting them publicly.
