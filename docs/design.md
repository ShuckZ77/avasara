# Design: Dawn (light) + Royal (dark)

Feel: a well-made paper planner by day, a royal evening by night. Warm cream or deep maroon-black, one action colour per screen, maroon and gold as quiet accents, an editorial serif for big titles. Motion confirms what the user did and gently introduces the page once.

## Tokens (CSS variables; Tailwind reads them) · v1.2, contrast-checked 13 Dec 2026
Light = **Dawn with royal accents**. Dark = **Royal dark**. Users pick Light / Dark / System with the switcher in the header (saved per device; default System).

| Token | Light (Dawn + royal) | Dark (Royal) | Use |
| --- | --- | --- | --- |
| --paper | #FFF8EE | #16100F | Page background |
| --surface | #FFFFFF | #221819 | Cards, inputs |
| --ink | #2A1A10 | #F3ECDF | Text, primary (ink) button fill |
| --muted | #6E5A4A | #B8AE9F | Secondary text |
| --line | #F1D9B8 | #3A2A2B | Decorative dividers only |
| --line-strong | #9C7F64 | #7D6A5C | Input and slot borders (≥3:1) |
| --action | #FF8A3D saffron | #D9B872 gold | The one action per screen, selected slot |
| --on-action | #2A1A10 | #2A1A12 | Text on --action. Never white |
| --action-tint | #FFE8D6 | #3A2226 | Selected nav item, highlights |
| --accent-ink | #6E1A2F maroon | #E4C98F light gold | Links, focus ring, emphasised headline words, step numbers |
| --gold | #C9A45C | #D9B872 | Decorative lines, hover borders. **Never text** (2.35:1 on white) |
| --gold-ink | #8A6A2A | #D9B872 | Small gold text labels (4.77:1 light) |
| --logo-from / --logo-to / --logo-glyph | #6E1A2F / #9B2D45 / #E4C98F | same | Logo only: maroon tile, gold अ |
| --danger | #B8325F | #F0628F | Cancel, errors (tint #FBE6EC / #3A1A24) |
| --success | #2F7A4F | #5CB884 | Confirmed (tint #E6F2EA / #1B2E22) |
| --warning | #8A5A12 | #E0A84A | Waiting (tint #FBF0DC / #33270F) |

Exception: the footer India flag uses national colours (#FF9933, #FFFFFF, #138808, chakra #000080); nowhere else.

Part-of-day tabs (time picker): one-line pills, no counts. Selected tab takes the light of its time of day, mixed from brand hues: --part-morning (gold), --part-afternoon (saffron), --part-evening (rose), each with a matching -line border; dark-mode variants in tokens.css. Sunrise/Sun/Sunset icons from 640 px up. Ink on every tint ≥ 9:1.

Key ratios: maroon on paper 10.75 · on-action on saffron 7.14 · dark ink on paper 16.03 · dark muted on surface 7.91 · on-action on gold 8.80 · dark line-strong on surface 3.37.
v1.1 → v1.2: `saffron*` tokens renamed to `action*`; saffron-ink replaced by maroon `accent-ink`; rose removed (logo is now maroon); dark mode is Royal.

Visual reference: open `docs/design-board.html` in a browser. It shows every token, component state and screen, and agents can read its CSS directly.

Rules: ~70% paper/surface, ~20% ink, <10% action colour, gold only as thin accents. Gradient only in the logo; destructive actions use danger. A host's accent replaces saffron on their guest pages; darken it automatically if text contrast is under 4.5:1.

## Type
- Fraunces 600: page titles and event names only. While it loads, the phone's own serif stands in at Fraunces' width (`styles/fonts.css`), so headings keep their lines.
- Fonts are self-hosted (`apps/web/src/styles/fonts/`, OFL), never loaded from Google: no visitor data goes to third parties.
- Plus Jakarta Sans: everything else (UI and body); body 15–16 px, labels 13 px, never below 12 px; +0.01em tracking under 14 px. Hindi: Noto Sans Devanagari (Jakarta has no Devanagari).
- Font smoothing: platform default in light mode; grayscale (thin) only in dark mode.
- Fluid sizes: `.text-display` (40–76 px), `.text-section` (28–44 px), `.text-lede` (16–19 px) via clamp().
- Hindi: Tiro Devanagari Hindi for headings, Noto Sans Devanagari for body.
- Times use tabular numbers (`font-variant-numeric: tabular-nums`).

## Layout
4 px grid. 1 px borders, not shadows. Radius 10 px inputs and slots, 16 px cards. Pills for choices (length, place, presets, filters), rectangles for actions; Google's own buttons are the exception. Left-aligned text; centred only on the confirmation screen. Guest pages designed at 375 px first. Host pages: header and content share one width (`max-w-6xl`), so the menu lines up with the logo; cards keep the phone layout until 1024 px. Circles in a flex row need `shrink-0`.

Links inside sentences are underlined (colour alone is not enough); menu, footer, card and button links are not.

Booking card actions: rows of 40 px buttons. To come: Remind first (tinted, the useful next step), then Call for phone-call meetings (`tel:` with the country code), WhatsApp and Email; last Move and Cancel. Started: "Did Rahul come?" takes the first row, without Remind. Over: the last row is Book next and Say thank you. The mark sits beside the name as a word: Came (success tint), Didn't come (warning tint: a fact, not a fault). After a tap Remind reads "Opened 10:12" and "Again", never "Sent". The address and number are plain text above.

## States
Hover: surface 4% darker · Pressed: scale 0.98 · Focus: 2 px saffron-ink ring, 2 px offset · Selected slot: saffron fill, 2 px ink border, ink text · Disabled: 40% opacity.

## Motion
| Moment | Motion | Time |
| --- | --- | --- |
| Button tap | scale 0.98 → 1 | 100 ms |
| Pick a slot | fill fades in | 150 ms |
| Change day | times cross-fade + 8 px slide | 200 ms |
| Next step | slide 16 px + fade | 220 ms |
| Confirmed | check mark draws once | 400 ms |
| Toast | slide up, auto-hide 4 s | 200 ms |
| Dialog | fade + scale 0.98 → 1 | 180 ms |
| Hero entrance | fade + 14 px rise, staggered, once at load (no script) | 500 ms |
| Front page blocks | settle up 28 px as they scroll in, tied to the scroll (`.rise`, CSS only); never fade, so text is always readable | follows the scroll |
| Card hover | lift 4 px + gold border | 200 ms |
| Loading | placeholder blocks, soft pulse; no spinners on guest pages | 1.2 s loop |
| My Home sections | fade + 6 px rise, one after another (`.stagger`, `--d` = order, 55 ms apart), once | 380 ms |
| A setting changes state | new text fades in place (`.swap`); status pill and icon tile cross-fade colour | 260-500 ms |
| "Needs you" dot | soft ring widens 3 times, then rests (`.pulse-dot`) | 1.6 s × 3 |
| Google "x of 2 on" bars | each bar fills left to right, 80 ms apart | 500 ms |

Ease-out to enter, faster ease-in to exit. Animate opacity and transform only. `prefers-reduced-motion`: no slides, fades ≤ 100 ms. No confetti, parallax, scroll-jacking or looping animation. Owner's request (15 Dec 2026): the main action button gets one soft sheen when it appears or becomes ready, and on hover (`.sheen`, CSS only, behind the words). While Google's sign-in button loads, the same sheen passes by until it is ready (`.sheen-wait`). One-time entrances are allowed (v1.2), but no text waits for a scroll (owner, 2 Jan 2027). CSS transitions first; the Motion library only for step transitions and the check mark.

## Components
Button (ink, outline, quiet), Input, PhoneInput (+91 default), DayStrip, MonthCalendar, TimeSlot, TimezonePicker, FieldBuilder row, BookingCard, EmptyState, Toast, Dialog, Tabs, Table with phone card view, AvatarHeader, WhatsAppShare, DebugPanel.

## Avoid the AI-generated look
| Don't | Do |
| --- | --- |
| Purple/blue gradients, glowing blobs | Flat cream and ink; gradient only in the logo |
| Sparkle or magic-wand icons on AI features | Name the action: "Paste times". Owner's exception (15 Dec 2026): small twinkling gold stars on the "Coming soon" label (`ComingSoon.tsx`) |
| Glass blur, heavy shadows | 1 px borders |
| Everything in identical rounded cards | Lists and tables for data; cards only for clickable things |
| "Supercharge your scheduling" hero | Product screenshot + one plain sentence |
| Emoji as icons | Lucide icons, 1.5 px stroke, sparingly |
| Inter everywhere | Fraunces + Instrument Sans |
| Fake testimonials, stock logos | Real screenshots, real star count, or nothing |
| Lorem ipsum | Real examples: "Priya Sharma, 30-min intro call" |

Voice (owner, 15 Dec 2026): professional and elegant first, then one dry smile per section ("We see when you are busy. Never why."). The smile sits in the last words, never in the fact. Signature: "Avasara is Sanskrit for the right moment. This seems like one." Never on a host's booking page.

Copy: short, plain, second person. "Pick a time", "You're booked", "Times shown in Asia/Kolkata". No exclamation marks.

## Hallmark (optional design auditor)
[nutlope/hallmark](https://github.com/nutlope/hallmark) is an MIT skill for Claude Code, Codex and Cursor that checks pages for AI-generated patterns, contrast, focus, reduced motion and phone layout. It outputs standalone HTML/CSS, not React.
- Use it to generate the static public landing page, and to audit built pages at the end of Week 1 and each phase (`sloplint --render`).
- Don't use it to build app screens, and don't install its edit-time hook (costs tokens on every edit).
- Read its scripts before installing, as with any third-party skill.

## Third-party brand exception
The "Continue with Google" button uses Google's own colours (the four-colour G; white with #747775 border in light mode, #131314 with #8E918F border in dark mode), as Google's sign-in branding rules require. This is the only place non-token colours are allowed. https://developers.google.com/identity/branding-guidelines
