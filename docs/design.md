# Design: Dawn

Feel: a well-made paper planner. Warm cream, dark ink, one saffron action per screen, an editorial serif for titles. Motion only confirms what the user just did.

## Tokens (CSS variables; Tailwind reads them) · v1.1, contrast-checked 4 Dec 2026
| Token | Light | Dark | Use |
| --- | --- | --- | --- |
| --paper | #FFF8EE | #17110C | Page background |
| --surface | #FFFFFF | #221A14 | Cards, inputs |
| --ink | #2A1A10 | #F6EBDD | Text, primary button fill |
| --muted | #6E5A4A | #B9A693 | Secondary text |
| --line | #F1D9B8 | #3A2C21 | Decorative dividers only |
| --line-strong | #9C7F64 | #8A735E | Input and slot borders (≥3:1) |
| --saffron | #FF8A3D | #FF9A55 | Fill for the one action and the selected slot. Text on it is always ink, never white (white = 2.35:1, fails) |
| --saffron-tint | #FFE8D6 | #3A2516 | Selected nav item, highlights |
| --saffron-ink | #C2410C | #FFB27A | Links, focus ring (4.91:1 on paper) |
| --on-saffron | #2A1A10 | #2A1A10 | Text on saffron, both modes (dark-mode ink is cream and fails on saffron) |
| --rose | #E0457B | #F0628F | Logo gradient end only |
| --danger | #B8325F | #F0628F | Cancel, errors (tint #FBE6EC) |
| --success | #2F7A4F | #5CB884 | Confirmed (tint #E6F2EA) |
| --warning | #8A5A12 | #E0A84A | Waiting (agent bookings, unconfirmed) (tint #FBF0DC) |

Visual reference: open `docs/design-board.html` in a browser. It shows every token, component state and screen, and agents can read its CSS directly.

Rules: ~70% paper/surface, ~20% ink, <10% saffron. Rose only in the logo; destructive actions use danger. A host's accent replaces saffron on their guest pages; darken it automatically if text contrast is under 4.5:1.

## Type
- Fraunces 600: page titles and event names only.
- Instrument Sans: everything else; body 15–16 px, labels 13 px.
- Hindi: Tiro Devanagari Hindi for headings, Noto Sans Devanagari for body.
- Times use tabular numbers (`font-variant-numeric: tabular-nums`).

## Layout
4 px grid. 1 px borders, not shadows. Radius 10 px inputs and slots, 16 px cards; no pill buttons. Left-aligned text; centred only on the confirmation screen. Guest pages designed at 375 px first.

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
| Loading | placeholder blocks, soft pulse; no spinners on guest pages | 1.2 s loop |

Ease-out to enter, faster ease-in to exit. Animate opacity and transform only. `prefers-reduced-motion`: no slides, fades ≤ 100 ms. No confetti, parallax, scroll effects or auto-playing hero animation. CSS transitions first; the Motion library only for step transitions and the check mark.

## Components
Button (ink, outline, quiet), Input, PhoneInput (+91 default), DayStrip, MonthCalendar, TimeSlot, TimezonePicker, FieldBuilder row, BookingCard, EmptyState, Toast, Dialog, Tabs, Table with phone card view, AvatarHeader, WhatsAppShare, DebugPanel.

## Avoid the AI-generated look
| Don't | Do |
| --- | --- |
| Purple/blue gradients, glowing blobs | Flat cream and ink; gradient only in the logo |
| Sparkle or magic-wand icons on AI features | Name the action: "Paste times" |
| Glass blur, heavy shadows | 1 px borders |
| Everything in identical rounded cards | Lists and tables for data; cards only for clickable things |
| "Supercharge your scheduling" hero | Product screenshot + one plain sentence |
| Emoji as icons | Lucide icons, 1.5 px stroke, sparingly |
| Inter everywhere | Fraunces + Instrument Sans |
| Fake testimonials, stock logos | Real screenshots, real star count, or nothing |
| Lorem ipsum | Real examples: "Priya Sharma, 30-min intro call" |

Copy: short, plain, second person. "Pick a time", "You're booked", "Times shown in Asia/Kolkata". No exclamation marks.

## Hallmark (optional design auditor)
[nutlope/hallmark](https://github.com/nutlope/hallmark) is an MIT skill for Claude Code, Codex and Cursor that checks pages for AI-generated patterns, contrast, focus, reduced motion and phone layout. It outputs standalone HTML/CSS, not React.
- Use it to generate the static public landing page, and to audit built pages at the end of Week 1 and each phase (`sloplint --render`).
- Don't use it to build app screens, and don't install its edit-time hook (costs tokens on every edit).
- Read its scripts before installing, as with any third-party skill.
