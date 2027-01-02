import { cn } from '@/lib/utils'

/** Tools side by side: a table on wide screens, one card per row on phones (the same HTML, so nothing is said twice). */
export function Comparison({ label, tools, rows }: { label: string; tools: string[]; rows: [string, ...string[]][] }) {
  return (
    <table aria-label={label} className="block w-full text-left text-[15px] md:table md:border-collapse md:text-[14.5px]">
      <thead className="sr-only md:not-sr-only md:table-header-group">
        <tr>
          <th scope="col" className="border-b border-line-strong p-3 pl-0 align-bottom font-semibold">Feature</th>
          {tools.map((t, i) => <th key={t} scope="col" className={cn('border-b border-line-strong p-3 align-bottom font-semibold', !i && 'text-accent-ink')}>{t}</th>)}
        </tr>
      </thead>
      <tbody className="grid gap-3 md:table-row-group">
        {rows.map(([feature, ...values]) => (
          <tr key={feature} className="grid gap-2 rounded-2xl border border-line bg-surface p-4 md:table-row md:border-0 md:bg-transparent">
            <th scope="row" className="text-[16.5px] font-semibold md:border-b md:border-line md:p-3 md:pl-0 md:align-top md:text-[14.5px]">{feature}</th>
            {values.map((v, i) => (
              <td key={tools[i]} className="md:border-b md:border-line md:p-3 md:align-top">
                <span aria-hidden="true" className={cn('block text-[13.5px] md:hidden', i ? 'text-muted-foreground' : 'font-semibold text-accent-ink')}>{tools[i]}</span>
                {v}
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  )
}
