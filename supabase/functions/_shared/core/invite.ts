// The host's own words in the calendar invite, with a few fill-in words. Plain text only.
export const INVITE_WORDS = ['{guest}', '{host}', '{meeting}'] as const
export const INVITE_NOTE_MAX = 500

const first = (name: string) => name.trim().split(/\s+/)[0]

export function fillNote(note: string, v: { guest: string; host: string; meeting: string }): string {
  const words: Record<string, string> = { '{guest}': first(v.guest), '{host}': first(v.host), '{meeting}': v.meeting }
  return note.replace(/\{(guest|host|meeting)\}/g, (w) => words[w]).trim()
}

/** A host's own meeting link: https only, no spaces or quotes. Same rule as meeting_details.join_link. */
export const goodJoinLink = (s: string) => {
  if (s.length > 500 || !/^https:\/\/[^\s<>"]+$/.test(s)) return false
  try { const u = new URL(s); return u.hostname.includes('.') && !u.username && !u.password } catch { return false }
}
