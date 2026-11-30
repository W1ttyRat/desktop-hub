// Per-project organization of past sessions: custom names, pins, user groups and manual order.
// Pure data + reducer, shared by main (sanitize on write) and renderer (edits, drag and drop, keyboard).

export interface SessionGroup {
  id: string
  name: string
  collapsed: boolean
  /** Session ids in manual order. */
  items: string[]
}

export interface SessionOrg {
  /** sessionId → custom name ('' or missing = use the first-prompt title). */
  names: Record<string, string>
  pinned: string[]
  /** Group order = array order. */
  groups: SessionGroup[]
  /** Manual order of ungrouped sessions. Ids not listed anywhere count as ungrouped, newest first, on top. */
  loose: string[]
}

/** Minimal view of an index entry this module needs. */
export interface OrgEntry {
  sessionId: string
  title: string
  firstPrompt?: string
  lastUsed: number
}

export const MAX_NAME = 80
export const MAX_GROUPS = 50
export const MAX_IDS = 1000
const MAX_ID_LEN = 128

export const emptyOrg = (): SessionOrg => ({ names: {}, pinned: [], groups: [], loose: [] })

/** null = the ungrouped list. */
export type Container = string | null

export type OrgAction =
  | { type: 'rename'; id: string; name: string }
  | { type: 'togglePin'; id: string }
  | { type: 'addGroup'; groupId: string; name: string }
  | { type: 'renameGroup'; groupId: string; name: string }
  | { type: 'removeGroup'; groupId: string }
  | { type: 'toggleCollapse'; groupId: string }
  /**
   * Put `id` into `to` so it lands at position `index` of that container's *displayed* list
   * (`displayed` = what the user sees there now, pinned first). Used by drag and drop and "move to group".
   */
  | { type: 'move'; id: string; to: Container; index: number; displayed: string[] }
  /** Keyboard: swap with the neighbour in the displayed list (stays within its pin class). */
  | { type: 'step'; id: string; dir: -1 | 1; displayed: string[] }
  | { type: 'moveGroup'; groupId: string; index: number }

const clampName = (s: string): string => s.replace(/\s+/g, ' ').trim().slice(0, MAX_NAME)
const without = (list: string[], id: string): string[] => list.filter((x) => x !== id)

/** Remove `id` from every container (it is about to be placed somewhere). */
function detach(org: SessionOrg, id: string): SessionOrg {
  return {
    ...org,
    loose: without(org.loose, id),
    groups: org.groups.map((g) => (g.items.includes(id) ? { ...g, items: without(g.items, id) } : g))
  }
}

function setItems(org: SessionOrg, to: Container, items: string[]): SessionOrg {
  if (to === null) {
    // Keep ungrouped ids the caller did not show (e.g. ones not in the index right now) after the shown ones.
    const rest = org.loose.filter((x) => !items.includes(x))
    return { ...org, loose: [...items, ...rest] }
  }
  return {
    ...org,
    groups: org.groups.map((g) => {
      if (g.id !== to) return g
      const rest = g.items.filter((x) => !items.includes(x))
      return { ...g, items: [...items, ...rest] }
    })
  }
}

/** Moves the first item matching `is` to `index` (clamped). Same array if not found or already there. */
export function moveItem<T>(list: readonly T[], is: (x: T) => boolean, index: number): T[] {
  const i = list.findIndex(is)
  if (i < 0) return list as T[]
  const rest = list.filter((_, k) => k !== i)
  const j = Math.max(0, Math.min(index, rest.length))
  if (j === i) return list as T[]
  return [...rest.slice(0, j), list[i], ...rest.slice(j)]
}

/** Stable partition: pinned first, each part in the given order. */
export function pinnedFirst(ids: string[], pinned: readonly string[]): string[] {
  const p = new Set(pinned)
  return [...ids.filter((x) => p.has(x)), ...ids.filter((x) => !p.has(x))]
}

export function containerOf(org: SessionOrg, id: string): Container {
  return org.groups.find((g) => g.items.includes(id))?.id ?? null
}

export function reduceOrg(org: SessionOrg, a: OrgAction): SessionOrg {
  switch (a.type) {
    case 'rename': {
      const names = { ...org.names }
      const n = clampName(a.name)
      if (n) names[a.id] = n
      else delete names[a.id]
      return { ...org, names }
    }
    case 'togglePin':
      return { ...org, pinned: org.pinned.includes(a.id) ? without(org.pinned, a.id) : [...org.pinned, a.id] }
    case 'addGroup': {
      const name = clampName(a.name)
      if (!name || org.groups.length >= MAX_GROUPS || org.groups.some((g) => g.id === a.groupId)) return org
      return { ...org, groups: [...org.groups, { id: a.groupId, name, collapsed: false, items: [] }] }
    }
    case 'renameGroup': {
      const name = clampName(a.name)
      if (!name) return org
      return { ...org, groups: org.groups.map((g) => (g.id === a.groupId ? { ...g, name } : g)) }
    }
    case 'removeGroup': {
      const g = org.groups.find((x) => x.id === a.groupId)
      if (!g) return org
      // Its sessions go back to the top of the ungrouped list, in the group's order.
      return { ...org, groups: org.groups.filter((x) => x !== g), loose: [...g.items, ...org.loose] }
    }
    case 'toggleCollapse':
      return { ...org, groups: org.groups.map((g) => (g.id === a.groupId ? { ...g, collapsed: !g.collapsed } : g)) }
    case 'move': {
      if (a.to !== null && !org.groups.some((g) => g.id === a.to)) return org
      // `index` is a slot in `displayed` as shown (dragged row included): moving down shifts it by one.
      const from = a.displayed.indexOf(a.id)
      const shown = without(a.displayed, a.id)
      const at = from >= 0 && from < a.index ? a.index - 1 : a.index
      const i = Math.max(0, Math.min(at, shown.length))
      const items = pinnedFirst([...shown.slice(0, i), a.id, ...shown.slice(i)], org.pinned)
      return setItems(detach(org, a.id), a.to, items)
    }
    case 'step': {
      const shown = pinnedFirst(a.displayed, org.pinned)
      const i = shown.indexOf(a.id)
      const j = i + a.dir
      if (i < 0 || j < 0 || j >= shown.length) return org
      const pin = new Set(org.pinned)
      if (pin.has(shown[i]) !== pin.has(shown[j])) return org
      const next = shown.slice()
      ;[next[i], next[j]] = [next[j], next[i]]
      return setItems(org, containerOf(org, a.id), next)
    }
    case 'moveGroup': {
      const groups = moveItem(org.groups, (g) => g.id === a.groupId, a.index)
      return groups === org.groups ? org : { ...org, groups }
    }
  }
}

export interface Arranged<E extends OrgEntry> {
  loose: E[]
  groups: Array<{ group: SessionGroup; entries: E[] }>
}

/** What the session list shows: ids unknown to the index are skipped (kept in the store), pinned first. */
export function arrangeSessions<E extends OrgEntry>(entries: readonly E[], org: SessionOrg): Arranged<E> {
  const byId = new Map(entries.map((e) => [e.sessionId, e]))
  const placed = new Set<string>([...org.loose, ...org.groups.flatMap((g) => g.items)])
  const pick = (ids: string[]): E[] =>
    pinnedFirst(ids, org.pinned).flatMap((id) => {
      const e = byId.get(id)
      return e ? [e] : []
    })
  const fresh = entries
    .filter((e) => !placed.has(e.sessionId))
    .sort((a, b) => b.lastUsed - a.lastUsed)
    .map((e) => e.sessionId)
  return {
    loose: pick([...fresh, ...org.loose]),
    groups: org.groups.map((group) => ({ group, entries: pick(group.items) }))
  }
}

export const displayName = (e: OrgEntry, org: SessionOrg): string => org.names[e.sessionId] || e.title

/** Case-insensitive; every whitespace-separated term must appear in the custom name, title or first prompt. */
export function searchSessions<E extends OrgEntry>(entries: readonly E[], org: SessionOrg, query: string): E[] {
  const terms = query.toLowerCase().split(/\s+/).filter(Boolean)
  if (terms.length === 0) return [...entries]
  return entries.filter((e) => {
    const hay = `${org.names[e.sessionId] ?? ''}\n${e.title}\n${e.firstPrompt ?? ''}`.toLowerCase()
    return terms.every((t) => hay.includes(t))
  })
}

/** Ids worth keeping in the 200-entry session index even when old: pinned, named or grouped. */
export function protectedIds(org: SessionOrg): string[] {
  return [...org.pinned, ...Object.keys(org.names), ...org.groups.flatMap((g) => g.items)]
}

const isId = (v: unknown): v is string => typeof v === 'string' && v.length > 0 && v.length <= MAX_ID_LEN

function idList(v: unknown, seen: Set<string>): string[] {
  if (!Array.isArray(v)) return []
  const out: string[] = []
  for (const x of v) {
    if (seen.size >= MAX_IDS) break
    if (!isId(x) || seen.has(x)) continue
    seen.add(x)
    out.push(x)
  }
  return out
}

/**
 * Coerces untrusted/corrupt input to a valid org. Unknown session ids are kept (an entry may come back);
 * a session sits in at most one container (first wins).
 */
export function sanitizeOrg(v: unknown): SessionOrg {
  if (typeof v !== 'object' || v === null) return emptyOrg()
  const o = v as Record<string, unknown>
  const names: Record<string, string> = {}
  if (typeof o.names === 'object' && o.names !== null && !Array.isArray(o.names)) {
    for (const [k, n] of Object.entries(o.names as Record<string, unknown>)) {
      if (Object.keys(names).length >= MAX_IDS) break
      if (!isId(k) || typeof n !== 'string') continue
      const c = clampName(n)
      if (c) names[k] = c
    }
  }
  const pinned = idList(o.pinned, new Set())
  const placed = new Set<string>()
  const groups: SessionGroup[] = []
  const groupIds = new Set<string>()
  if (Array.isArray(o.groups)) {
    for (const g of o.groups) {
      if (groups.length >= MAX_GROUPS) break
      if (typeof g !== 'object' || g === null) continue
      const r = g as Record<string, unknown>
      const name = typeof r.name === 'string' ? clampName(r.name) : ''
      if (!isId(r.id) || groupIds.has(r.id) || !name) continue
      groupIds.add(r.id)
      groups.push({ id: r.id, name, collapsed: r.collapsed === true, items: idList(r.items, placed) })
    }
  }
  const loose = idList(o.loose, placed)
  return { names, pinned, groups, loose }
}
