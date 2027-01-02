/** Small things this browser remembers. Storage can be blocked (private windows, strict settings): then nothing is
 *  remembered, and nothing breaks. https://developer.mozilla.org/docs/Web/API/Window/localStorage#exceptions */
export function recall(key: string): string | null {
  try { return localStorage.getItem(key) } catch { return null }
}
export function remember(key: string, value: string | null): void {
  try { if (value === null) localStorage.removeItem(key); else localStorage.setItem(key, value) } catch { /* not remembered */ }
}
