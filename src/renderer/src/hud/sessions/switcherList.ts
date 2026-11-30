import { arrangeSessions, displayName, searchSessions, type SessionOrg } from '@shared/projects/sessionOrg'
import type { SessionIndexEntry } from '@shared/ipc'

export interface OpenTab {
  tabId: string
  sessionId: string | null
  /** What to call it: custom name, else the first prompt, else "New session". */
  title: string
}

export interface OpenRow extends OpenTab {
  active: boolean
}

export interface PastRow {
  sessionId: string
  title: string
  lastUsed: number
  pinned: boolean
}

export interface SwitcherList {
  open: OpenRow[]
  past: PastRow[]
}

/** Title for an open tab: custom name (by session id) > index title > first prompt > "New session". */
export function openTitle(sessionId: string | null, firstPrompt: string | undefined, past: readonly SessionIndexEntry[], org: SessionOrg): string {
  const entry = sessionId ? past.find((e) => e.sessionId === sessionId) : undefined
  if (entry) return displayName(entry, org)
  if (sessionId && org.names[sessionId]) return org.names[sessionId]
  const p = firstPrompt?.replace(/\s+/g, ' ').trim()
  return p ? (p.length > 60 ? `${p.slice(0, 59)}…` : p) : 'New session'
}

/** Open tabs first, then past sessions (pinned first, newest first). A past session already open in a tab is listed once, as open. */
export function buildSwitcher(opts: {
  tabs: readonly OpenTab[]
  activeTabId: string | null
  past: readonly SessionIndexEntry[]
  org: SessionOrg
  query: string
}): SwitcherList {
  const terms = opts.query.toLowerCase().split(/\s+/).filter(Boolean)
  const open = opts.tabs
    .filter((t) => terms.every((w) => t.title.toLowerCase().includes(w)))
    .map((t): OpenRow => ({ ...t, active: t.tabId === opts.activeTabId }))
  const openIds = new Set(opts.tabs.flatMap((t) => (t.sessionId ? [t.sessionId] : [])))
  const matched = new Set(searchSessions(opts.past, opts.org, opts.query).map((e) => e.sessionId))
  const arranged = arrangeSessions(opts.past, opts.org)
  const ordered = [...arranged.loose, ...arranged.groups.flatMap((g) => g.entries)]
  const pinned = new Set(opts.org.pinned)
  const past = ordered
    .filter((e) => matched.has(e.sessionId) && !openIds.has(e.sessionId))
    .map((e): PastRow => ({ sessionId: e.sessionId, title: displayName(e, opts.org), lastUsed: e.lastUsed, pinned: pinned.has(e.sessionId) }))
  return { open, past }
}

/** Compact relative time: "now", "5 min", "3 h", "2 d", else a date. */
export function relTime(ts: number, now = Date.now()): string {
  const s = Math.max(0, (now - ts) / 1000)
  if (s < 60) return 'now'
  if (s < 3600) return `${Math.floor(s / 60)} min`
  if (s < 86400) return `${Math.floor(s / 3600)} h`
  if (s < 86400 * 14) return `${Math.floor(s / 86400)} d`
  return new Date(ts).toLocaleDateString()
}
