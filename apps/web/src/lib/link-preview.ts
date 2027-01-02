// The link preview of a booking page (WhatsApp, LinkedIn, Slack...): the host's name instead of the front page's words.
// Pure text work, used by functions/u/[[path]].ts and tested in Vitest. Tags: https://ogp.me
export interface Card { name: string; headline: string | null; meetings: { title: string; minutes: number; place: string }[] }

/** Programs that read a page to draw a preview. A person who is matched by mistake still gets the same working page. */
export const PREVIEW_BOT = /WhatsApp\/|facebookexternalhit|Facebot|Twitterbot|LinkedInBot|Slackbot|TelegramBot|Discordbot|SkypeUriPreview|redditbot|Applebot|Pinterestbot|Googlebot|bingbot|embedly/i

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;')
/** One line, no control or direction-changing characters, cut at `most`. */
// eslint-disable-next-line no-control-regex
const line = (s: string, most: number) => { const t = [...s.replace(/[\u0000-\u001F\u007F-\u009F\u200B-\u200F\u202A-\u202E\u2060-\u2069\uFEFF]/g, ' ').replace(/\s+/g, ' ').trim()]; return t.length > most ? `${t.slice(0, most - 1).join('')}…` : t.join('') }

export function previewText(card: Card | null): { title: string; text: string } {
  if (!card) return { title: 'Book a time', text: 'Made with Avasara' }
  const [one, ...more] = card.meetings
  return {
    title: `Book a time with ${line(card.name, 80)}`,
    text: one && !more.length ? `${line(one.title, 80)}, ${one.minutes} min, ${line(one.place, 40)}. Pick a time that suits you.`
      : card.headline ? line(card.headline, 120) : 'Pick a meeting and a time that suits you.',
  }
}

/** The address the page itself asks for its data, so the preview needs no setting of its own. Null in a build without a server. */
export const slotsUrl = (html: string) => /https:\/\/[a-z0-9-]+\.supabase\.co\/functions\/v1\/slots(?:\?forceFunctionRegion=[a-z0-9-]+)?(?=")/.exec(html)?.[0] ?? null

/** The same page with other words in its <head>. Replacements are functions, so "$&" in a name stays plain text. */
export function withPreview(html: string, card: Card | null, url: string): string {
  const { title, text } = previewText(card)
  const origin = new URL(url).origin
  const meta = (attr: string, key: string, value: string) => (h: string) => h.replace(new RegExp(`(<meta ${attr}="${key}" content=")[^"]*(")`), (_m, a, b) => a + esc(value) + b)
  return [
    (h: string) => h.replace(/<title>[^<]*<\/title>/, () => `<title>${esc(title)} | Avasara</title>`),
    meta('name', 'description', text), meta('property', 'og:title', title), meta('property', 'og:description', text), meta('property', 'og:url', url),
    meta('property', 'og:image', `${origin}/brand/avasara-round-512.png`), meta('property', 'og:image:width', '512'), meta('property', 'og:image:height', '512'),
    meta('property', 'og:image:alt', 'Avasara'), meta('name', 'twitter:card', 'summary'),
  ].reduce((h, f) => f(h), html)
}
