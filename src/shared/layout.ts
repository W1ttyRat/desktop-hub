/** Panel layout model: a 12-column snap grid with vertical compaction. Pure; the renderer and the store both use it. */

export const GRID_COLS = 12
/** Below this container width the grid stacks into one column (reading order = y, then x). */
export const NARROW_PX = 760

export interface PanelDef {
  id: string
  title: string
  /** Default position/size, in grid cells. */
  x: number
  y: number
  w: number
  h: number
  minW: number
  minH: number
}

export interface PanelItem {
  id: string
  x: number
  y: number
  w: number
  h: number
}

export interface Layout {
  v: 1
  items: PanelItem[]
  hidden: string[]
}

const int = (n: unknown): n is number => typeof n === 'number' && Number.isFinite(n)

export function clampItem(it: PanelItem, def: PanelDef, cols = GRID_COLS): PanelItem {
  const w = Math.min(cols, Math.max(def.minW, Math.round(it.w)))
  const h = Math.max(def.minH, Math.round(it.h))
  const x = Math.min(cols - w, Math.max(0, Math.round(it.x)))
  const y = Math.max(0, Math.round(it.y))
  return { id: it.id, x, y, w, h }
}

export function collides(a: PanelItem, b: PanelItem): boolean {
  return a.id !== b.id && a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h
}

/**
 * Settle a set of items: `pinned` (the one being dragged/resized, if any) keeps its place, every other item
 * is pushed down until nothing overlaps, then lifted up as far as it can go (gravity).
 */
export function compact(items: PanelItem[], pinnedId?: string): PanelItem[] {
  const pinned = items.find((i) => i.id === pinnedId)
  const rest = items
    .filter((i) => i.id !== pinnedId)
    .map((i) => ({ ...i }))
    .sort((a, b) => a.y - b.y || a.x - b.x)
  const placed: PanelItem[] = pinned ? [{ ...pinned }] : []
  for (const it of rest) {
    // lift: start at the top, move down past whatever blocks
    it.y = 0
    for (;;) {
      const hit = placed.find((p) => collides(it, p))
      if (!hit) break
      it.y = hit.y + hit.h
    }
    placed.push(it)
  }
  const order = new Map(items.map((i, n) => [i.id, n]))
  return placed.sort((a, b) => (order.get(a.id) ?? 0) - (order.get(b.id) ?? 0))
}

export function defaultLayout(defs: PanelDef[]): Layout {
  return { v: 1, items: compact(defs.map((d) => ({ id: d.id, x: d.x, y: d.y, w: d.w, h: d.h }))), hidden: [] }
}

/**
 * Read a saved layout against the current panel definitions (migration): unknown panels are dropped,
 * panels added since are placed at their default spot, every item is clamped to its minimum size.
 * Anything unreadable gives the default layout.
 */
export function sanitizeLayout(raw: unknown, defs: PanelDef[]): Layout {
  if (typeof raw !== 'object' || raw === null) return defaultLayout(defs)
  const r = raw as { items?: unknown; hidden?: unknown }
  if (!Array.isArray(r.items)) return defaultLayout(defs)
  const byId = new Map(defs.map((d) => [d.id, d]))
  const hidden = new Set<string>(Array.isArray(r.hidden) ? r.hidden.filter((h): h is string => typeof h === 'string' && byId.has(h)) : [])
  const items: PanelItem[] = []
  const seen = new Set<string>()
  for (const it of r.items) {
    if (typeof it !== 'object' || it === null) continue
    const o = it as Record<string, unknown>
    const def = typeof o.id === 'string' ? byId.get(o.id) : undefined
    if (!def || seen.has(def.id) || !int(o.x) || !int(o.y) || !int(o.w) || !int(o.h)) continue
    seen.add(def.id)
    items.push(clampItem({ id: def.id, x: o.x, y: o.y, w: o.w, h: o.h }, def))
  }
  for (const d of defs) {
    if (!seen.has(d.id)) items.push({ id: d.id, x: d.x, y: d.y, w: d.w, h: d.h })
  }
  const visible = items.filter((i) => !hidden.has(i.id))
  const settled = compact(visible)
  const hiddenItems = items.filter((i) => hidden.has(i.id))
  return { v: 1, items: [...settled, ...hiddenItems], hidden: [...hidden] }
}

export function visibleItems(l: Layout): PanelItem[] {
  const h = new Set(l.hidden)
  return l.items.filter((i) => !h.has(i.id))
}

function withVisible(l: Layout, next: PanelItem[]): Layout {
  const ids = new Set(next.map((i) => i.id))
  return { ...l, items: [...next, ...l.items.filter((i) => !ids.has(i.id))] }
}

/** Move a panel to a cell; the others make room. */
export function moveItem(l: Layout, defs: PanelDef[], id: string, x: number, y: number): Layout {
  const def = defs.find((d) => d.id === id)
  const vis = visibleItems(l)
  const cur = vis.find((i) => i.id === id)
  if (!def || !cur) return l
  const moved = clampItem({ ...cur, x, y }, def)
  return withVisible(l, compact(vis.map((i) => (i.id === id ? moved : i)), id))
}

/** Resize a panel (never below its minimum, never past the right edge); the others make room. */
export function resizeItem(l: Layout, defs: PanelDef[], id: string, w: number, h: number): Layout {
  const def = defs.find((d) => d.id === id)
  const vis = visibleItems(l)
  const cur = vis.find((i) => i.id === id)
  if (!def || !cur) return l
  const sized = clampItem({ ...cur, w, h }, def)
  return withVisible(l, compact(vis.map((i) => (i.id === id ? sized : i)), id))
}

export function hideItem(l: Layout, id: string): Layout {
  if (l.hidden.includes(id) || !l.items.some((i) => i.id === id)) return l
  const hidden = [...l.hidden, id]
  const vis = l.items.filter((i) => !hidden.includes(i.id))
  return { ...l, hidden, items: [...compact(vis), ...l.items.filter((i) => hidden.includes(i.id))] }
}

/** Bring a hidden panel back: dropped below everything, then settled (it floats up into any free gap). */
export function showItem(l: Layout, defs: PanelDef[], id: string): Layout {
  if (!l.hidden.includes(id)) return l
  const def = defs.find((d) => d.id === id)
  const cur = l.items.find((i) => i.id === id)
  if (!def || !cur) return l
  const hidden = l.hidden.filter((h) => h !== id)
  const vis = l.items.filter((i) => !hidden.includes(i.id) && i.id !== id)
  const bottom = vis.reduce((m, i) => Math.max(m, i.y + i.h), 0)
  const back = clampItem({ ...cur, x: 0, y: bottom }, def)
  return { ...l, hidden, items: compact([...vis, back]) .concat(l.items.filter((i) => hidden.includes(i.id))) }
}

/** Total rows used by the visible panels. */
export function rowCount(l: Layout): number {
  return visibleItems(l).reduce((m, i) => Math.max(m, i.y + i.h), 0)
}

/** One-column order for narrow windows: reading order of the saved grid. */
export function stackOrder(l: Layout): PanelItem[] {
  return [...visibleItems(l)].sort((a, b) => a.y - b.y || a.x - b.x)
}

/** Shape check for what the renderer sends over IPC before it is stored. */
export function parseSaved(raw: unknown): Layout | null {
  if (typeof raw !== 'object' || raw === null) return null
  const r = raw as { items?: unknown; hidden?: unknown }
  if (!Array.isArray(r.items)) return null
  const items: PanelItem[] = []
  for (const it of r.items.slice(0, 64)) {
    const o = it as Record<string, unknown>
    if (typeof o?.id !== 'string' || !int(o.x) || !int(o.y) || !int(o.w) || !int(o.h)) return null
    items.push({ id: o.id, x: o.x, y: o.y, w: o.w, h: o.h })
  }
  const hidden = Array.isArray(r.hidden) ? r.hidden.filter((h): h is string => typeof h === 'string').slice(0, 64) : []
  return { v: 1, items, hidden }
}
