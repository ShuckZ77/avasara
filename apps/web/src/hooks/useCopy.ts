import { useState } from 'react'
import { track } from '@/lib/analytics'

/** Copies a link or a ready text; `copied` names what was just copied, for two seconds. */
export function useCopy() {
  const [copied, setCopied] = useState<string | null>(null)
  async function copy(text: string, what = text) {
    try {
      await navigator.clipboard.writeText(text)
      setCopied(what)
      window.setTimeout(() => setCopied(null), 2000)
      track('link_shared', { via: 'copy' })
    } catch {
      window.prompt('Copy:', text)
    }
  }
  return { copied, copy }
}
