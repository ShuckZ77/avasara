# Avasara PRD (condensed)

Source of truth for product decisions. Long-form version with diagrams: Claude Doc "Avasara PRD" (a readable copy, refreshed each phase).

## What and for whom
- Open-source (MIT) booking app replacing Calendly-style tools.
- Users: hosts who sell 1:1 time (coaches, counsellors, advisors, tutors, consultants, creators) and their guests. Orgs and teams come in v2.
- Promise: sign in with Google, set hours, share a link in under 3 minutes; bookings land in the host's own Google.

## Headline features
1. WhatsApp sharing, one-tap reminders, link previews, QR codes (MVP to P3; no Meta approval).
2. Bookings mirrored to the host's own Google Sheet + Drive folder (P2).
3. Link-in-bio host page (P3).
4. Paste-to-propose with AI (P4).
5. AI assistants can book via MCP, guest confirms by email (P6).

## Phases
| Phase | Ships |
| --- | --- |
| MVP (days 1–8) | Google sign-in, Calendar booking with Meet link, Supabase, guest page on GitHub Pages, WhatsApp share |
| P1 | Reschedule/cancel links, Gmail confirmations and reminders, buffers, daily cap, anti-spam |
| P2 | Sheet mirror + Drive email copies |
| P3 | Full form builder, link-in-bio, QR, rich link previews |
| P4 | AI: paste-to-propose, ask-to-book, event writer, reply drafts, translate |
| P5 | Public REST API, keys, webhooks, org intake, embed |
| P6 | MCP server for AI agents |
| P7 | Hindi, accessibility, README/demo, Google verification |
| P8 | Docker + SQLite self-host |
| P9 | Sheets-only mode (Apps Script backend) |
| P10 | Hosted cloud on Cloudflare, instance admin |
| v1.5 | WhatsApp Business API reminders, Instagram comment-to-DM, meeting brief, intake summary, insights, no-show guard, file upload, conditional fields, recurring, Zapier |
| v2 | Payments (Razorpay + Stripe), teams, round-robin, group sessions, Outlook, WhatsApp booking bot |

## Non-goals for now
Payments, teams, native mobile apps, reading the host's inbox (Google "restricted" scope).

## Business
Self-host free forever. Hosted cloud later: free for individuals, Pro about $5/month (WhatsApp API, custom domain, no branding, more AI, payments), Teams about $8/user.
