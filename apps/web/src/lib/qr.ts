// A small QR code maker for booking links (no library). Text up to 106 bytes, error correction level M (about 15% of
// the code may be dirty or torn). Follows ISO/IEC 18004, versions 1 to 6. Verified by decoding its output with an
// independent reader (jsQR) on 15 Dec 2026; qr.test.ts pins that verified result.

/** Per version: data bytes per block, error correction bytes per block, blocks. */
const SIZES = [[16, 10, 1], [28, 16, 1], [44, 26, 1], [32, 18, 2], [43, 24, 2], [27, 16, 4]] as const

// Arithmetic in GF(256) for the Reed-Solomon error correction.
const EXP = new Uint8Array(512)
const LOG = new Uint8Array(256)
for (let i = 0, x = 1; i < 255; i++) { EXP[i] = EXP[i + 255] = x; LOG[x] = i; x = x & 128 ? (x << 1) ^ 0x11d : x << 1 }
const mul = (a: number, b: number) => (a && b ? EXP[LOG[a] + LOG[b]] : 0)

function correction(data: number[], n: number): number[] {
  let gen = [1]
  for (let i = 0; i < n; i++) {
    const next = [...gen, 0]
    gen.forEach((g, j) => { next[j + 1] ^= mul(g, EXP[i]) })
    gen = next
  }
  const rem = [...data, ...Array<number>(n).fill(0)]
  for (let i = 0; i < data.length; i++) {
    const f = rem[i]
    if (f) gen.forEach((g, j) => { rem[i + j] ^= mul(g, f) })
  }
  return rem.slice(data.length)
}

const MASKS = [
  (r: number, c: number) => (r + c) % 2 === 0, (r: number) => r % 2 === 0, (_r: number, c: number) => c % 3 === 0, (r: number, c: number) => (r + c) % 3 === 0,
  (r: number, c: number) => (Math.floor(r / 2) + Math.floor(c / 3)) % 2 === 0, (r: number, c: number) => ((r * c) % 2) + ((r * c) % 3) === 0,
  (r: number, c: number) => (((r * c) % 2) + ((r * c) % 3)) % 2 === 0, (r: number, c: number) => (((r + c) % 2) + ((r * c) % 3)) % 2 === 0,
]

/** How hard a pattern is to scan (lower is better): runs, blocks, finder look-alikes, dark/light balance. */
function penalty(m: boolean[][]): number {
  const n = m.length
  let p = 0, dark = 0
  for (const line of [...m, ...m.map((_, c) => m.map((row) => row[c]))]) {
    let run = 1
    for (let i = 1; i <= n; i++) {
      if (i < n && line[i] === line[i - 1]) run++
      else { if (run >= 5) p += run - 2; run = 1 }
    }
    const s = line.map((x) => (x ? '1' : '0')).join('')
    for (let i = 0; i + 11 <= n; i++) if (s.startsWith('10111010000', i) || s.startsWith('00001011101', i)) p += 40
  }
  for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) {
    if (m[r][c]) dark++
    if (r && c && m[r][c] === m[r - 1][c] && m[r][c] === m[r][c - 1] && m[r][c] === m[r - 1][c - 1]) p += 3
  }
  return p + Math.floor(Math.abs((dark * 100) / (n * n) - 50) / 5) * 10
}

/** The code as rows of dark (true) and light squares, without the quiet border. Throws if the text is too long. */
export function qrMatrix(text: string): boolean[][] {
  const bytes = [...new TextEncoder().encode(text)]
  const v = SIZES.findIndex(([d, , b]) => bytes.length + 2 <= d * b)
  if (v < 0) throw new Error('Too long for a QR code')
  const [dataLen, eccLen, blocks] = SIZES[v]

  // Byte mode (0100), length, the bytes, then padding.
  const bits: number[] = []
  const put = (value: number, len: number) => { for (let i = len - 1; i >= 0; i--) bits.push((value >> i) & 1) }
  put(4, 4); put(bytes.length, 8); bytes.forEach((b) => put(b, 8))
  const total = dataLen * blocks * 8
  put(0, Math.min(4, total - bits.length))
  while (bits.length % 8) bits.push(0)
  for (let pad = 0xec; bits.length < total; pad ^= 0xec ^ 0x11) put(pad, 8)
  const words = Array.from({ length: total / 8 }, (_, i) => bits.slice(i * 8, i * 8 + 8).reduce((a, b) => a * 2 + b, 0))
  const data = Array.from({ length: blocks }, (_, i) => words.slice(i * dataLen, (i + 1) * dataLen))
  const ecc = data.map((d) => correction(d, eccLen))
  const stream: number[] = []
  const send = (from: number[][], len: number) => { for (let i = 0; i < len; i++) for (const b of from) for (let k = 7; k >= 0; k--) stream.push((b[i] >> k) & 1) }
  send(data, dataLen); send(ecc, eccLen)

  // Fixed patterns: three corner squares, timing lines, the small alignment square.
  const n = 21 + v * 4
  const grid: (boolean | null)[][] = Array.from({ length: n }, () => Array<boolean | null>(n).fill(null))
  const square = (r0: number, c0: number, reach: number, dark: (d: number) => boolean) => {
    for (let r = -reach; r <= reach; r++) for (let c = -reach; c <= reach; c++) if (grid[r0 + r]?.[c0 + c] !== undefined) grid[r0 + r][c0 + c] = dark(Math.max(Math.abs(r), Math.abs(c)))
  }
  for (const [r, c] of [[3, 3], [3, n - 4], [n - 4, 3]]) square(r, c, 4, (d) => d !== 2 && d !== 4)
  if (v) square(n - 7, n - 7, 2, (d) => d !== 1)
  for (let i = 8; i < n - 8; i++) grid[6][i] = grid[i][6] = i % 2 === 0
  const format: [number, number][][] = [[], []] // two copies of the 15 format bits, most important first
  for (let i = 0; i < 15; i++) {
    format[0].push(i < 6 ? [8, i] : i < 8 ? [8, i + 1] : i === 8 ? [7, 8] : [14 - i, 8])
    format[1].push(i < 7 ? [n - 1 - i, 8] : [8, n - 15 + i])
  }
  for (const copy of format) for (const [r, c] of copy) grid[r][c] = false
  grid[n - 8][8] = true

  // Data runs up and down in two-column strips from the right, skipping the timing column.
  const cells: [number, number][] = []
  for (let col = n - 1, up = true; col > 0; col -= 2, up = !up) {
    if (col === 6) col--
    for (let i = 0; i < n; i++) for (const c of [col, col - 1]) { const r = up ? n - 1 - i : i; if (grid[r][c] === null) cells.push([r, c]) }
  }
  let best: boolean[][] = [], bestScore = Infinity
  MASKS.forEach((mask, k) => {
    const m = grid.map((row) => row.map(Boolean))
    cells.forEach(([r, c], i) => { m[r][c] = !!stream[i] !== mask(r, c) })
    let rem = k << 10 // level M is 00, then the mask number
    for (let i = 12; i >= 10; i--) if ((rem >> i) & 1) rem ^= 0x537 << (i - 10)
    const code = ((k << 10) | rem) ^ 0x5412
    for (const copy of format) copy.forEach(([r, c], i) => { m[r][c] = !!((code >> (14 - i)) & 1) })
    const score = penalty(m)
    if (score < bestScore) { best = m; bestScore = score }
  })
  return best
}

/** SVG path (one unit per square, inside a 4-square white border). */
export function qrPath(m: boolean[][]): { d: string; size: number } {
  return { d: m.flatMap((row, r) => row.map((x, c) => (x ? `M${c + 4} ${r + 4}h1v1h-1z` : ''))).join(''), size: m.length + 8 }
}
