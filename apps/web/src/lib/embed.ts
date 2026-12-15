// The small conversation between our embedded page and public/embed.js on the host's website.
export type EmbedMessage = { avasara: 'height'; height: number } | { avasara: 'booked'; meeting: string; start: string; end: string }

export const framed = () => { try { return window.top !== window.self } catch { return true } }

/** To whichever site shows us. '*' is fine because nothing here is private. */
export function tellParent(m: EmbedMessage) {
  if (framed()) window.parent.postMessage(m, '*')
}

/** What a host pastes into their website. */
export const embedCode = (site: string, handle: string) => ({
  inline: `<div data-avasara="${handle}"></div>\n<script async src="${site}/embed.js"></script>`,
  popup: `<a href="${site}/u/${handle}" data-avasara-popup="${handle}">Book a time</a>\n<script async src="${site}/embed.js"></script>`,
})
