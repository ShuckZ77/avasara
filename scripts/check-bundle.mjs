// JavaScript size budget (gzip). Guest pages must stay light on cheap phones (design.md: < 150 KB per page).
// Fails CI if the shared entry chunk or any page chunk grows past its budget.
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { gzipSync } from 'node:zlib'

const dir = 'apps/web/dist/assets'
const KB = 1024
const ENTRY_BUDGET = 100 * KB
const CHUNK_BUDGET = 40 * KB

const rows = readdirSync(dir).filter((f) => f.endsWith('.js')).map((f) => ({ f, gz: gzipSync(readFileSync(join(dir, f))).length }))
const over = []
for (const { f, gz } of rows.sort((a, b) => b.gz - a.gz)) {
  const budget = f.startsWith('index-') ? ENTRY_BUDGET : CHUNK_BUDGET
  const ok = gz <= budget
  if (!ok) over.push(f)
  console.log(`${ok ? 'ok  ' : 'OVER'} ${(gz / KB).toFixed(1).padStart(6)} KB  (budget ${budget / KB} KB)  ${f}`)
}
if (over.length) {
  console.error(`\nBundle budget exceeded: ${over.join(', ')}`)
  process.exit(1)
}
