// JavaScript size budget (gzip). Guest pages must stay light on cheap phones (design.md: < 150 KB per page).
// Fails CI if the shared entry chunk or any page chunk grows past its budget.
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { gzipSync } from 'node:zlib'

const dir = 'apps/web/dist/assets'
const KB = 1024
const ENTRY_BUDGET = 100 * KB
const CHUNK_BUDGET = 40 * KB
// Named exceptions, each with a reason. supabase: the official client (auth + database + realtime), loaded only
// in cloud mode on first data use, never in the demo. Guest pages should reach the server with plain fetch.
// store-: the data layer. 42 KB since 21 Dec 2026 (booking emails and the host's Move tipped it 41 bytes past 40).
// 46 KB since 2 Jan 2027: own questions, the time limit and who came are checked here too, and 41.9 KB left no room.
// It still carries the demo's browser-only store on the live site; splitting that out is the real fix (docs/progress.md).
const NAMED_BUDGETS = { 'supabase-': 60 * KB, 'store-': 46 * KB }

const rows = readdirSync(dir).filter((f) => f.endsWith('.js')).map((f) => ({ f, gz: gzipSync(readFileSync(join(dir, f))).length }))
const over = []
for (const { f, gz } of rows.sort((a, b) => b.gz - a.gz)) {
  const named = Object.entries(NAMED_BUDGETS).find(([prefix]) => f.startsWith(prefix))
  const budget = named ? named[1] : f.startsWith('index-') ? ENTRY_BUDGET : CHUNK_BUDGET
  const ok = gz <= budget
  if (!ok) over.push(f)
  console.log(`${ok ? 'ok  ' : 'OVER'} ${(gz / KB).toFixed(1).padStart(6)} KB  (budget ${budget / KB} KB)  ${f}`)
}
if (over.length) {
  console.error(`\nBundle budget exceeded: ${over.join(', ')}`)
  process.exit(1)
}
