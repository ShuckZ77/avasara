import { useLayoutEffect } from 'react'

/** Guides and legal pages arrive as ready HTML (#static, written by static-text.ts), so people and crawlers can read
 *  them before any JavaScript. Once React has drawn the same page, drop that copy in the same frame. */
export function useReplacesStatic() {
  useLayoutEffect(() => { document.getElementById('static')?.remove() }, [])
}
