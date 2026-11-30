// Phase 54: pure activity, filter, sort and group rules of the project list, shared by main and the renderer.
import { defaultCardPrefs, sanitizeCardPrefs, type CardPrefs } from './cardPrefs'
import type { Project } from '../ipc'

const DAY_MS = 86_400_000
/** "Used more" counts sessions and commits in this window. */
export const USE_WINDOW_DAYS = 30

export interface ProjectActivity {
  /** Latest hub session use or git commit (ms), null when there is none. */
  last: number | null
  /** Sessions + commits in the last USE_WINDOW_DAYS days. */
  uses: number
  /** The repo has changed or untracked files. */
  dirty: boolean
}

/** What is read from git for one project; cached by main so counts can age without asking git again. */
export interface GitActivity {
  lastCommit: number | null
  /** Commit times (ms) of the last USE_WINDOW_DAYS days. */
  commitTimes: number[]
  dirty: boolean
}

export function buildActivity(sessionTimes: readonly number[], git: GitActivity, now: number): ProjectActivity {
  const all = git.lastCommit === null ? sessionTimes : [...sessionTimes, git.lastCommit]
  const since = now - USE_WINDOW_DAYS * DAY_MS
  return {
    last: all.length ? all.reduce((a, b) => Math.max(a, b)) : null,
    uses: [...sessionTimes, ...git.commitTimes].filter((t) => t >= since).length,
    dirty: git.dirty
  }
}

export const SORT_MODES = [
  { id: 'recent', label: 'Recent activity' },
  { id: 'used', label: 'Most used' },
  { id: 'name', label: 'Name' },
  { id: 'manual', label: 'Manual (drag and drop)' }
] as const
export type ProjectSort = (typeof SORT_MODES)[number]['id']
export const ACTIVITY_FILTERS = ['all', 'active', 'inactive'] as const
export type ActivityFilter = (typeof ACTIVITY_FILTERS)[number]
export const SOURCE_FILTERS = ['all', 'documents', 'manual'] as const
export type SourceFilter = (typeof SOURCE_FILTERS)[number]

export const MAX_INACTIVE_DAYS = 3650

export interface ProjectListSettings {
  sort: ProjectSort
  activity: ActivityFilter
  source: SourceFilter
  dirtyOnly: boolean
  showHidden: boolean
  /** No activity for this many days = inactive. */
  inactiveDays: number
  inactiveCollapsed: boolean
  /** Project paths in the user's own order ('manual' sort). */
  manualOrder: string[]
  /** Card view, size and fields (phase 57). */
  cards: CardPrefs
}

export const DEFAULT_LIST_SETTINGS: ProjectListSettings = {
  sort: 'recent',
  activity: 'all',
  source: 'all',
  dirtyOnly: false,
  showHidden: false,
  inactiveDays: 30,
  inactiveCollapsed: true,
  manualOrder: [],
  cards: defaultCardPrefs()
}

/** Any stored or IPC value to valid settings; bad fields fall back to the default. */
export function sanitizeListSettings(raw: unknown): ProjectListSettings {
  const o = (typeof raw === 'object' && raw !== null ? raw : {}) as Record<string, unknown>
  const d = DEFAULT_LIST_SETTINGS
  const bool = (v: unknown, fallback: boolean): boolean => (typeof v === 'boolean' ? v : fallback)
  const days = typeof o.inactiveDays === 'number' && Number.isFinite(o.inactiveDays) ? Math.round(o.inactiveDays) : d.inactiveDays
  return {
    sort: SORT_MODES.find((m) => m.id === o.sort)?.id ?? d.sort,
    activity: ACTIVITY_FILTERS.find((f) => f === o.activity) ?? d.activity,
    source: SOURCE_FILTERS.find((f) => f === o.source) ?? d.source,
    dirtyOnly: bool(o.dirtyOnly, d.dirtyOnly),
    showHidden: bool(o.showHidden, d.showHidden),
    inactiveDays: Math.min(MAX_INACTIVE_DAYS, Math.max(1, days)),
    inactiveCollapsed: bool(o.inactiveCollapsed, d.inactiveCollapsed),
    cards: sanitizeCardPrefs(o.cards),
    manualOrder: Array.isArray(o.manualOrder)
      ? o.manualOrder.filter((p): p is string => typeof p === 'string' && p !== '').slice(0, 2000)
      : []
  }
}

/** Activity that is not collected yet (null) counts as active, so nothing hides before it is known. */
export function isInactive(p: Project, days: number, now: number): boolean {
  if (!p.activity) return false
  return p.activity.last === null || now - p.activity.last > days * DAY_MS
}

const byName = (a: Project, b: Project): number => a.name.localeCompare(b.name, undefined, { sensitivity: 'base' })
const lastOf = (p: Project): number => p.activity?.last ?? 0

export function sortProjects(projects: readonly Project[], sort: ProjectSort, manualOrder: readonly string[] = []): Project[] {
  const rank = new Map(manualOrder.map((path, i) => [path, i]))
  const at = (p: Project): number => rank.get(p.path) ?? manualOrder.length
  const compare: Record<ProjectSort, (a: Project, b: Project) => number> = {
    recent: (a, b) => lastOf(b) - lastOf(a) || byName(a, b),
    used: (a, b) => (b.activity?.uses ?? 0) - (a.activity?.uses ?? 0) || lastOf(b) - lastOf(a) || byName(a, b),
    name: byName,
    manual: (a, b) => at(a) - at(b) || byName(a, b)
  }
  return [...projects].sort(compare[sort])
}

/** The chip filters (text search is separate). */
export function applyFilters(projects: readonly Project[], s: ProjectListSettings, now: number): Project[] {
  return projects.filter((p) => {
    if (p.hidden && !s.showHidden) return false
    if (s.source !== 'all' && p.source !== s.source) return false
    if (s.dirtyOnly && !p.activity?.dirty) return false
    return s.activity === 'all' || isInactive(p, s.inactiveDays, now) === (s.activity === 'inactive')
  })
}

export const GROUP_IDS = ['pinned', 'active', 'inactive'] as const
export type GroupId = (typeof GROUP_IDS)[number]
export type ProjectGroups = Record<GroupId, Project[]>

/** Pinned (active or not), then active, then inactive; each sorted by the chosen mode. */
export function groupProjects(projects: readonly Project[], s: ProjectListSettings, now: number): ProjectGroups {
  const out: ProjectGroups = { pinned: [], active: [], inactive: [] }
  for (const p of sortProjects(projects, s.sort, s.manualOrder))
    out[p.pinned ? 'pinned' : isInactive(p, s.inactiveDays, now) ? 'inactive' : 'active'].push(p)
  return out
}

export const flattenGroups = (g: ProjectGroups): Project[] => GROUP_IDS.flatMap((id) => g[id])

/** One flat list in the same order, for the project picker and other lists. */
export function orderProjects(projects: readonly Project[], s: ProjectListSettings, now: number): Project[] {
  return flattenGroups(groupProjects(projects, s, now))
}

/**
 * A new manual order with `id` moved before or after `target`. `shown` is every project path in the current display
 * order, so the first drag keeps what the user sees.
 */
export function moveInOrder(shown: readonly string[], id: string, target: string, after: boolean): string[] {
  if (id === target || !shown.includes(id) || !shown.includes(target)) return [...shown]
  const rest = shown.filter((p) => p !== id)
  rest.splice(rest.indexOf(target) + (after ? 1 : 0), 0, id)
  return rest
}

/**
 * Keeps every card where it is (`held`) while showing the new data (`fresh`): used while the pointer is on the list.
 * Gone projects drop out; new ones go to the end of their group.
 */
export function holdGroups(held: ProjectGroups, fresh: ProjectGroups): ProjectGroups {
  const now = new Map(flattenGroups(fresh).map((p) => [p.path, p]))
  const known = new Set(flattenGroups(held).map((p) => p.path))
  const keep = (id: GroupId): Project[] => [
    ...held[id].flatMap((p) => now.get(p.path) ?? []),
    ...fresh[id].filter((p) => !known.has(p.path))
  ]
  return { pinned: keep('pinned'), active: keep('active'), inactive: keep('inactive') }
}
