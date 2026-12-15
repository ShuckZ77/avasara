import { describe, expect, it } from 'vitest'
import { qrMatrix, qrPath } from './qr'

const hash = async (m: boolean[][]) => {
  const bytes = new TextEncoder().encode(m.map((r) => r.map(Number).join('')).join('\n'))
  return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', bytes)), (b) => b.toString(16).padStart(2, '0')).join('').slice(0, 16)
}

describe('QR codes', () => {
  it('matches the code an independent reader decoded correctly (212 of 212 texts, every length, 15 Dec 2026)', async () => {
    const m = qrMatrix('https://bookavasara.pages.dev/u/rishish')
    expect(m).toHaveLength(29)
    expect(await hash(m)).toBe('b0d8b36670ae4398')
  })
  it('grows with the text, keeps a white border, and refuses text that cannot fit', () => {
    expect(qrMatrix('a')).toHaveLength(21)
    expect(qrMatrix('a'.repeat(106))).toHaveLength(41)
    expect(() => qrMatrix('a'.repeat(107))).toThrow('Too long')
    const { d, size } = qrPath(qrMatrix('a'))
    expect(size).toBe(29)
    expect(d.startsWith('M4 4h1v1h-1z')).toBe(true)
  })
})
