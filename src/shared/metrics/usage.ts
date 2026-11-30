/** Phase 22: token + cost usage, persisted per (session, day, model) and aggregated for the usage page. */

/** Project path, or null for the hub's own one-shot calls (persona lines etc.). */
export interface UsageEntry {
  id: string
  /** Local calendar day, YYYY-MM-DD. */
  day: string
  project: string | null
  /** 'session' for real tabs, otherwise the one-shot's name ('persona'). */
  source: string
  sessionId: string | null
  model: string
  costUsd: number
  inputTokens: number
  outputTokens: number
  cacheReadTokens: number
  cacheWriteTokens: number
}

export interface UsageNumbers {
  costUsd: number
  inputTokens: number
  outputTokens: number
  cacheReadTokens: number
  cacheWriteTokens: number
}

export const ZERO: UsageNumbers = { costUsd: 0, inputTokens: 0, outputTokens: 0, cacheReadTokens: 0, cacheWriteTokens: 0 }
export const NUM_KEYS = ['costUsd', 'inputTokens', 'outputTokens', 'cacheReadTokens', 'cacheWriteTokens'] as const

const num = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : 0)

export function dayKey(ms: number): string {
  const d = new Date(ms)
  const p = (n: number): string => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`
}

/** Monday (local) of the week containing the given day key, as a day key. */
export function weekKey(day: string): string {
  const [y, m, d] = day.split('-').map(Number)
  const back = (new Date(y, m - 1, d).getDay() + 6) % 7
  return dayKey(new Date(y, m - 1, d - back).getTime())
}

export const sumNumbers = (a: UsageNumbers, b: UsageNumbers): UsageNumbers => ({
  costUsd: a.costUsd + b.costUsd,
  inputTokens: a.inputTokens + b.inputTokens,
  outputTokens: a.outputTokens + b.outputTokens,
  cacheReadTokens: a.cacheReadTokens + b.cacheReadTokens,
  cacheWriteTokens: a.cacheWriteTokens + b.cacheWriteTokens
})

const pick = (e: UsageNumbers): UsageNumbers => ({
  costUsd: e.costUsd,
  inputTokens: e.inputTokens,
  outputTokens: e.outputTokens,
  cacheReadTokens: e.cacheReadTokens,
  cacheWriteTokens: e.cacheWriteTokens
})

const isZero = (n: UsageNumbers): boolean => NUM_KEYS.every((k) => n[k] === 0)

export const totalTokens = (n: UsageNumbers): number => n.inputTokens + n.outputTokens + n.cacheReadTokens + n.cacheWriteTokens

/** SDK `modelUsage` (cumulative per query) -> plain numbers per model. */
export function modelsFromSdk(modelUsage: unknown): Record<string, UsageNumbers> {
  const out: Record<string, UsageNumbers> = {}
  if (typeof modelUsage !== 'object' || modelUsage === null) return out
  for (const [model, raw] of Object.entries(modelUsage as Record<string, unknown>)) {
    const r = (raw ?? {}) as Record<string, unknown>
    out[model] = {
      costUsd: num(r.costUSD),
      inputTokens: num(r.inputTokens),
      outputTokens: num(r.outputTokens),
      cacheReadTokens: num(r.cacheReadInputTokens),
      cacheWriteTokens: num(r.cacheCreationInputTokens)
    }
  }
  return out
}

/** Add an increment to the entry with the same id (or create it). */
export function addDelta(entries: UsageEntry[], e: UsageEntry): UsageEntry[] {
  const i = entries.findIndex((x) => x.id === e.id)
  if (i < 0) return [...entries, e]
  const merged = { ...entries[i], ...sumNumbers(entries[i], e) }
  return entries.map((x, j) => (j === i ? merged : x))
}

/**
 * Add a session's *cumulative* per-model totals. Only what is not already recorded for that
 * (session, model) is added, to today's entry; so a resumed session (whose first result carries the earlier
 * turns) is not counted twice. A total below what is recorded means the counter was reset (/clear): count it whole.
 */
export function applyCumulative(
  entries: UsageEntry[],
  snap: { sessionId: string; project: string; day: string; models: Record<string, UsageNumbers> }
): UsageEntry[] {
  let next = entries
  for (const [model, cum] of Object.entries(snap.models)) {
    const recorded = next
      .filter((e) => e.sessionId === snap.sessionId && e.model === model)
      .reduce<UsageNumbers>((a, e) => sumNumbers(a, e), ZERO)
    const reset = NUM_KEYS.some((k) => cum[k] < recorded[k])
    const delta = { ...ZERO }
    for (const k of NUM_KEYS) delta[k] = reset ? cum[k] : cum[k] - recorded[k]
    if (isZero(delta)) continue
    next = addDelta(next, {
      id: `s|${snap.sessionId}|${snap.day}|${model}`,
      day: snap.day,
      project: snap.project,
      source: 'session',
      sessionId: snap.sessionId,
      model,
      ...delta
    })
  }
  return next
}

/** One-shot call (persona line…): own "hub" row, one entry per (day, source, model). */
export function oneShotEntry(source: string, day: string, model: string, n: UsageNumbers): UsageEntry {
  return { id: `h|${source}|${day}|${model}`, day, project: null, source, sessionId: null, model, ...pick(n) }
}

export function sanitizeEntries(raw: unknown): UsageEntry[] {
  if (!Array.isArray(raw)) return []
  const out: UsageEntry[] = []
  for (const r of raw) {
    if (typeof r !== 'object' || r === null) continue
    const o = r as Record<string, unknown>
    if (typeof o.id !== 'string' || typeof o.day !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(o.day) || typeof o.model !== 'string') continue
    out.push({
      id: o.id,
      day: o.day,
      project: typeof o.project === 'string' ? o.project : null,
      source: typeof o.source === 'string' ? o.source : 'session',
      sessionId: typeof o.sessionId === 'string' ? o.sessionId : null,
      model: o.model,
      costUsd: num(o.costUsd),
      inputTokens: num(o.inputTokens),
      outputTokens: num(o.outputTokens),
      cacheReadTokens: num(o.cacheReadTokens),
      cacheWriteTokens: num(o.cacheWriteTokens)
    })
  }
  return out
}

export type GroupBy = 'project' | 'day' | 'week' | 'model'
export interface UsageGroup extends UsageNumbers {
  key: string
  /** Number of entries (rows) folded in. */
  rows: number
}

const projectKey = (e: UsageEntry): string => (e.project ?? '').toLowerCase()
/** Group key of the hub's own one-shot calls under `groupUsage(…, 'project')`. */
export const HUB_KEY = ''

/** Totals per group; project key is the lowercased path ('' = hub). Sorted: day/week newest first, others by cost. */
export function groupUsage(entries: UsageEntry[], by: GroupBy): UsageGroup[] {
  const m = new Map<string, UsageGroup>()
  for (const e of entries) {
    const key = by === 'project' ? projectKey(e) : by === 'day' ? e.day : by === 'week' ? weekKey(e.day) : e.model
    const g = m.get(key) ?? { key, rows: 0, ...ZERO }
    m.set(key, { ...g, ...sumNumbers(g, e), rows: g.rows + 1 })
  }
  const list = [...m.values()]
  return by === 'day' || by === 'week' ? list.sort((a, b) => b.key.localeCompare(a.key)) : list.sort((a, b) => b.costUsd - a.costUsd)
}

export interface SessionUsage extends UsageNumbers {
  sessionId: string
  project: string
  lastDay: string
}

export type SessionSort = 'cost' | 'tokens' | 'date'

export function sessionsUsage(entries: UsageEntry[], sort: SessionSort): SessionUsage[] {
  const m = new Map<string, SessionUsage>()
  for (const e of entries) {
    if (!e.sessionId) continue
    const g = m.get(e.sessionId) ?? { sessionId: e.sessionId, project: e.project ?? '', lastDay: e.day, ...ZERO }
    m.set(e.sessionId, { ...g, ...sumNumbers(g, e), lastDay: e.day > g.lastDay ? e.day : g.lastDay })
  }
  const cmp: Record<SessionSort, (a: SessionUsage, b: SessionUsage) => number> = {
    cost: (a, b) => b.costUsd - a.costUsd,
    tokens: (a, b) => totalTokens(b) - totalTokens(a),
    date: (a, b) => b.lastDay.localeCompare(a.lastDay)
  }
  return [...m.values()].sort(cmp[sort])
}

/** Cost + tokens for one project in the week containing `today`. */
export function projectWeek(entries: UsageEntry[], project: string, today: string): UsageNumbers {
  const wk = weekKey(today)
  const p = project.toLowerCase()
  return entries
    .filter((e) => e.project !== null && projectKey(e) === p && weekKey(e.day) === wk)
    .reduce<UsageNumbers>((a, e) => sumNumbers(a, e), ZERO)
}

const csvCell = (v: string | number): string => {
  const s = String(v)
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
}

export function usageCsv(entries: UsageEntry[]): string {
  const head = ['day', 'week_start', 'project', 'source', 'session_id', 'model', 'cost_usd', 'input_tokens', 'output_tokens', 'cache_read_tokens', 'cache_write_tokens']
  const rows = [...entries]
    .sort((a, b) => a.day.localeCompare(b.day) || a.id.localeCompare(b.id))
    .map((e) =>
      [e.day, weekKey(e.day), e.project ?? 'hub', e.source, e.sessionId ?? '', e.model, e.costUsd.toFixed(6), e.inputTokens, e.outputTokens, e.cacheReadTokens, e.cacheWriteTokens]
        .map(csvCell)
        .join(',')
    )
  return [head.join(','), ...rows].join('\r\n') + '\r\n'
}
