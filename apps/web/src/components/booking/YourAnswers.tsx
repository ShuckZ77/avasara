import { ChevronDown } from 'lucide-react'
import type { Answer } from '@core/questions.ts'

/** What the guest answered when they booked, on their private page. Closed: they know it, and can't change it here. */
export function YourAnswers({ answers, host }: { answers?: Answer[]; host: string }) {
  if (!answers?.length) return null
  return (
    <details className="group mt-3 rounded-2xl border border-line bg-surface px-5 text-[14.5px]">
      <summary className="-mx-2 flex min-h-12 cursor-pointer items-center justify-between rounded-lg px-2 font-medium [&::-webkit-details-marker]:hidden">Your answers<ChevronDown className="size-4 transition-transform group-open:rotate-180" aria-hidden="true" /></summary>
      <dl className="grid gap-3 border-t border-line pt-3">
        {answers.map(({ q, a }, i) => <div key={i}><dt className="text-[13.5px] wrap-anywhere text-muted-foreground">{q}</dt><dd className="wrap-anywhere whitespace-pre-line">{a}</dd></div>)}
      </dl>
      <p className="pt-3 pb-4 text-[13px] text-muted-foreground">To change an answer, tell {host}.</p>
    </details>
  )
}
