import { useState } from 'react'
import { Check, Copy } from 'lucide-react'
import { Button } from '@/components/ui/button'

/** Code or a key to copy, with a button that says when it worked. */
export function CopyBox({ text, label, onCopy }: { text: string; label: string; onCopy?: () => void }) {
  const [state, setState] = useState<'' | 'done' | 'failed'>('')
  async function copy() {
    try {
      await navigator.clipboard.writeText(text)
      setState('done')
      onCopy?.()
      window.setTimeout(() => setState(''), 2000)
    } catch {
      setState('failed') // the text is selectable right there
    }
  }
  return (
    <div className="min-w-0 rounded-xl border border-line bg-paper">
      <pre tabIndex={0} aria-label={label} className="max-h-64 overflow-auto p-3 font-mono text-[13px] leading-relaxed break-all whitespace-pre-wrap select-all">{text}</pre>
      <div className="flex flex-wrap items-center gap-2 border-t border-line px-2 py-1.5">
        <Button type="button" variant="ghost" className="px-2.5" onClick={copy} aria-label={`Copy ${label}`}>{state === 'done' ? <><Check className="size-4" aria-hidden="true" />Copied</> : <><Copy className="size-4" aria-hidden="true" />Copy</>}</Button>
        <span role="status" className="text-[13px] text-muted-foreground">{state === 'failed' ? 'Copying is blocked here. Tap the text to select it, then copy.' : ''}</span>
      </div>
    </div>
  )
}
