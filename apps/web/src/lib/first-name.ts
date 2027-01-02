/** How to greet someone: the first word, and the next one too after a title or an initial ("Dr. Asha", "K. Rahul"). */
export function firstName(name: string): string {
  const words = name.trim().split(/\s+/)
  const n = words.findIndex((w) => !/^(.|.*\.|dr|mr|mrs|ms|md|prof|shri|smt)$/iu.test(w))
  return (n < 0 ? words : words.slice(0, n + 1)).join(' ')
}
