import { useEffect, useState } from 'react'
import { Database as DbIcon, Download, Info, KeyRound, RefreshCw, RotateCcw } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { SiteHeader } from '@/components/layout/SiteHeader'
import type { LocalStore } from '@/data/local-store'
import { getStore } from '@/data/store'
import { SCHEMA } from '@/data/schema-info'
import type { TableName, Tables } from '@/data/rows'
import { cn } from '@/lib/utils'

const show = (v: unknown) => {
  if (v === null || v === undefined) return <span className="text-muted-foreground">null</span>
  const s = typeof v === 'object' ? JSON.stringify(v) : String(v)
  return s.length > 28 ? <span title={s}>{s.slice(0, 26)}…</span> : s
}

/** Developer view of the local database: tables, columns (same as the SQL schema) and live rows. */
export function Database() {
  const store = getStore()
  const local = store.kind === 'local' ? (store as LocalStore) : null
  const [tables, setTables] = useState<Tables | null>(null)
  const [active, setActive] = useState<TableName>('bookings')
  const [stamp, setStamp] = useState(0)

  useEffect(() => {
    let alive = true
    local?.dump().then((t) => { if (alive) setTables(t) })
    return () => { alive = false }
  }, [local, stamp])

  if (!local) return <p className="p-10">The Database page shows local data only. Use the Supabase dashboard for the online database.</p>

  const info = SCHEMA.find((s) => s.name === active)!
  const rows = (tables?.[active] ?? []) as unknown as Record<string, unknown>[]

  function exportJson() {
    const url = URL.createObjectURL(new Blob([JSON.stringify(tables, null, 2)], { type: 'application/json' }))
    Object.assign(document.createElement('a'), { href: url, download: 'avasara-local-db.json' }).click()
    URL.revokeObjectURL(url)
  }

  async function reset() {
    if (!window.confirm('Delete all local data in this browser and start again with the sample host?')) return
    await local!.reset()
    setStamp((s) => s + 1)
  }

  return (
    <div className="min-h-svh">
      <SiteHeader />
      <main className="mx-auto max-w-6xl px-[clamp(16px,4vw,40px)] py-8">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h1 className="flex items-center gap-2.5 text-3xl"><DbIcon className="size-7 text-accent-ink" strokeWidth={1.5} aria-hidden="true" />Database</h1>
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" onClick={() => setStamp((s) => s + 1)}><RefreshCw className="size-4" aria-hidden="true" />Refresh</Button>
            <Button variant="outline" onClick={exportJson} disabled={!tables}><Download className="size-4" aria-hidden="true" />Export JSON</Button>
            <Button variant="outline" onClick={reset}><RotateCcw className="size-4" aria-hidden="true" />Reset demo data</Button>
          </div>
        </div>
        <p className="mt-3 flex items-start gap-2 rounded-xl border border-line bg-action-tint/60 p-3 text-[14px]">
          <Info className="mt-0.5 size-4 shrink-0 text-accent-ink" strokeWidth={1.5} aria-hidden="true" />
          <span>
            Local database in this browser: <b>{local.backend.kind === 'indexeddb' ? 'IndexedDB (Dexie)' : 'localStorage (fallback)'}</b>.
            Tables and columns are identical to the Supabase schema (<code className="font-mono text-[13px]">supabase/migrations/0001_init.sql</code>).
            {local.backend.kind === 'indexeddb' && <> Also visible in Chrome: F12 → Application → IndexedDB → avasara.</>}
          </span>
        </p>

        <div className="mt-6 grid gap-6 lg:grid-cols-[220px_1fr]">
          <nav aria-label="Tables" className="grid content-start gap-1">
            {SCHEMA.map((t) => (
              <button
                key={t.name}
                type="button"
                aria-pressed={t.name === active}
                onClick={() => setActive(t.name)}
                className={cn('flex items-center justify-between rounded-[10px] px-3 py-2 text-left font-mono text-[13px]', t.name === active ? 'bg-action-tint font-semibold' : 'hover:bg-muted')}
              >
                {t.name}
                <span className="tabular rounded-full bg-surface px-2 text-[12px] text-muted-foreground">{tables ? tables[t.name].length : '…'}</span>
              </button>
            ))}
          </nav>

          <section aria-labelledby="t-title" className="min-w-0">
            <h2 id="t-title" className="font-mono text-xl">{info.name}</h2>
            <p className="mt-1 text-[14px]">{info.purpose}</p>
            <p className="mt-0.5 flex items-center gap-1.5 text-[13px] text-muted-foreground"><KeyRound className="size-3.5" aria-hidden="true" />Access: {info.access}</p>

            <h3 className="mt-5 mb-2 font-sans text-[14px] font-semibold">Columns</h3>
            <div className="flex flex-wrap gap-1.5">
              {info.columns.map((c) => (
                <span key={c.name} title={c.note} className="rounded-lg border border-line bg-surface px-2 py-1 font-mono text-[12px]">
                  {c.name} <span className="text-gold-ink">{c.type}</span>
                </span>
              ))}
            </div>

            <h3 className="mt-5 mb-2 font-sans text-[14px] font-semibold">Rows ({rows.length})</h3>
            {rows.length === 0 ? (
              <p className="rounded-xl border border-dashed border-line-strong p-6 text-center text-[14px] text-muted-foreground">No rows yet.</p>
            ) : (
              <div className="overflow-x-auto rounded-xl border border-line">
                <table className="w-full text-left font-mono text-[12px]">
                  <thead className="bg-muted">
                    <tr>{info.columns.map((c) => <th key={c.name} className="px-2.5 py-2 font-semibold whitespace-nowrap">{c.name}</th>)}</tr>
                  </thead>
                  <tbody>
                    {rows.map((r, i) => (
                      <tr key={i} className="border-t border-line">
                        {info.columns.map((c) => <td key={c.name} className="px-2.5 py-1.5 whitespace-nowrap">{show(r[c.name])}</td>)}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </div>
      </main>
    </div>
  )
}
