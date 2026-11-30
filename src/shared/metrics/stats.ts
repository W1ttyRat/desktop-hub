/** Phase 31: statistics types shared by main (aggregation, event log) and the renderer (charts). No input text is ever stored. */

/** What the light event log may hold. Only timestamp + kind + project; never text, tool input or summaries. */
export const STAT_KINDS = [
  'turn-start', 'turn-end', 'tool', 'permission', 'task-done', 'task-failed', 'todo-add', 'todo-done', 'poke', 'praise'
] as const
export type StatKind = (typeof STAT_KINDS)[number]
/** The renderer may log only mascot interactions; everything else is logged in main. */
export const CLIENT_KINDS: readonly StatKind[] = ['poke', 'praise']

export interface StatEvent {
  /** ms since epoch */
  t: number
  kind: StatKind
  /** Project path or null (hub / scratch list). */
  project: string | null
}

export const MAX_EVENTS = 5000
/** Events older than this are dropped when the log is written. */
export const MAX_EVENT_AGE_DAYS = 200

export const isKind = (v: unknown): v is StatKind => typeof v === 'string' && (STAT_KINDS as readonly string[]).includes(v)

export function sanitizeEvents(raw: unknown): StatEvent[] {
  if (!Array.isArray(raw)) return []
  const out: StatEvent[] = []
  for (const r of raw) {
    if (typeof r !== 'object' || r === null) continue
    const o = r as Record<string, unknown>
    if (typeof o.t !== 'number' || !Number.isFinite(o.t) || o.t <= 0 || !isKind(o.kind)) continue
    out.push({ t: o.t, kind: o.kind, project: typeof o.project === 'string' && o.project ? o.project : null })
  }
  return out
}

/** Append one event, drop the too old, keep at most MAX_EVENTS (oldest go first). */
export function appendEvent(events: StatEvent[], e: StatEvent, now: number): StatEvent[] {
  const cutoff = now - MAX_EVENT_AGE_DAYS * 86_400_000
  const next = [...events.filter((x) => x.t >= cutoff), e]
  return next.length > MAX_EVENTS ? next.slice(next.length - MAX_EVENTS) : next
}

export type StatsPeriod = 7 | 30 | 90
export const PERIODS: readonly StatsPeriod[] = [7, 30, 90]

export interface StatsRequest {
  days: StatsPeriod
  /** Project path, or null for everything. */
  project: string | null
}

export function parseRequest(raw: unknown): StatsRequest {
  const o = (typeof raw === 'object' && raw !== null ? raw : {}) as Record<string, unknown>
  const days = PERIODS.find((p) => p === o.days) ?? 30
  return { days, project: typeof o.project === 'string' && o.project ? o.project : null }
}

export interface DayStats {
  day: string
  costUsd: number
  tokens: number
  sessions: number
  commits: number
  turns: number
  /** Approximate time Claude worked (turn-start to turn-end pairs), ms. */
  runMs: number
  todosDone: number
  tasksDone: number
  tasksFailed: number
}

export interface Slice {
  key: string
  costUsd: number
  tokens: number
}

export interface WeekStats {
  /** Monday of the week, YYYY-MM-DD. */
  week: string
  commits: number
  sessions: number
  costUsd: number
}

export interface StatsTotals {
  costUsd: number
  tokens: number
  sessions: number
  commits: number
  todosDone: number
  tasksDone: number
  tasksFailed: number
  turns: number
  runMs: number
  tools: number
  permissions: number
  pokes: number
  praises: number
}

export interface StatsData {
  request: StatsRequest
  /** Oldest first, one entry per calendar day of the period (today last). */
  days: DayStats[]
  weeks: WeekStats[]
  totals: StatsTotals
  byProject: Slice[]
  byModel: Slice[]
  /** Turns started per local hour of day, index 0..23. */
  hours: number[]
  todo: { open: number; done: number; burndown: Array<{ day: string; open: number }> }
  files: Array<{ file: string; count: number }>
  /** Today is a record cost day / a spike, for the mascot. */
  notable: 'record' | 'spike' | null
  /** False when nothing at all was recorded in the period. */
  hasData: boolean
}
