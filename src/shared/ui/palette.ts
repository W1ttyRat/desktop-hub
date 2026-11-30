/** Command palette items + fuzzy filter (pure). */
export interface PaletteItem {
  id: string
  /** Group heading, e.g. "Project". */
  group: string
  label: string
  /** Extra searchable text (path, project name). */
  hint?: string
}

/** Match score: lower = better, null = no match. Prefix / word-start beat inside beat scattered. */
export function fuzzyScore(query: string, text: string): number | null {
  const q = query.toLowerCase().trim()
  if (!q) return 0
  const t = text.toLowerCase()
  const at = t.indexOf(q)
  if (at !== -1) return at === 0 ? 0 : t[at - 1] === ' ' ? 1 : 2 + at / 100
  let ti = 0
  let gaps = 0
  for (const ch of q.replace(/\s+/g, '')) {
    const next = t.indexOf(ch, ti)
    if (next === -1) return null
    gaps += next - ti
    ti = next + 1
  }
  // Scattered letters only count when they are close together; otherwise long labels match everything.
  return gaps <= q.replace(/\s+/g, '').length * 2 ? 10 + gaps : null
}

/** Items matching `query` (label first, then group + hint), best first; stable for equal scores. */
export function filterPalette<T extends PaletteItem>(items: T[], query: string): T[] {
  if (!query.trim()) return items
  const scored: [T, number, number][] = []
  items.forEach((it, i) => {
    const a = fuzzyScore(query, it.label)
    const b = fuzzyScore(query, `${it.group} ${it.label} ${it.hint ?? ''}`)
    let s = a !== null ? a : b !== null ? b + 20 : null
    // Built-in "Go" commands (Home, Open browser…) outrank an equally good project-name match.
    if (s !== null && it.group === 'Go') s -= 1.5
    if (s !== null) scored.push([it, s, i])
  })
  return scored.sort((x, y) => x[1] - y[1] || x[2] - y[2]).map((x) => x[0])
}
