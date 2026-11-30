import { dayKey, totalTokens, weekKey, type UsageEntry } from '@shared/metrics/usage'
import { pathKey } from '@shared/notifications/tasks'
import type { NoteDoc } from '@shared/projects/notes'
import type { DayStats, Slice, StatEvent, StatsData, StatsRequest, StatsTotals, WeekStats } from '@shared/metrics/stats'

export interface StatsInput {
  entries: UsageEntry[]
  events: StatEvent[]
  /** Commit times (ms) per project path. */
  commits: Array<{ project: string; t: number }>
  files: Array<{ file: string; count: number }>
  /** Todos right now (for the request's project, or all). */
  todoNow: { open: number; done: number }
  now: number
  req: StatsRequest
}

/** Most a single start-to-end pair may count; a missing "end" must not turn into a day of run time. */
const MAX_RUN_MS = 6 * 3_600_000

/** `n` calendar days ending at `today` (oldest first), by date arithmetic (DST-safe, never ms math). */
export function lastDays(today: number, n: number): string[] {
  const d = new Date(today)
  const out: string[] = []
  for (let i = n - 1; i >= 0; i--) out.push(dayKey(new Date(d.getFullYear(), d.getMonth(), d.getDate() - i).getTime()))
  return out
}

const emptyDay = (day: string): DayStats => ({
  day, costUsd: 0, tokens: 0, sessions: 0, commits: 0, turns: 0, runMs: 0, todosDone: 0, tasksDone: 0, tasksFailed: 0
})

/** Pair each turn-start with the next turn-end of the same project; returns the end time and the length. */
export function runPairs(events: StatEvent[]): Array<{ end: number; ms: number }> {
  const open = new Map<string, number>()
  const out: Array<{ end: number; ms: number }> = []
  for (const e of [...events].sort((a, b) => a.t - b.t)) {
    const k = e.project === null ? '' : pathKey(e.project)
    if (e.kind === 'turn-start') {
      if (!open.has(k)) open.set(k, e.t)
    } else if (e.kind === 'turn-end') {
      const s = open.get(k)
      open.delete(k)
      if (s !== undefined && e.t >= s && e.t - s <= MAX_RUN_MS) out.push({ end: e.t, ms: e.t - s })
    }
  }
  return out
}

const sortSlices = (m: Map<string, Slice>): Slice[] => [...m.values()].sort((a, b) => b.costUsd - a.costUsd || b.tokens - a.tokens)

export function buildStats(inp: StatsInput): StatsData {
  const { req, now } = inp
  const keys = lastDays(now, req.days)
  const idx = new Map(keys.map((k, i) => [k, i]))
  const days = keys.map(emptyDay)
  const want = req.project === null ? null : pathKey(req.project)
  const mine = (p: string | null): boolean => want === null || (p !== null && pathKey(p) === want)

  const sessionSets: Array<Set<string>> = keys.map(() => new Set())
  const byProject = new Map<string, Slice>()
  const byModel = new Map<string, Slice>()
  for (const e of inp.entries) {
    const i = idx.get(e.day)
    if (i === undefined || !mine(e.project)) continue
    const tk = totalTokens(e)
    days[i].costUsd += e.costUsd
    days[i].tokens += tk
    if (e.sessionId) sessionSets[i].add(e.sessionId)
    const pk = e.project === null ? '' : pathKey(e.project)
    const p = byProject.get(pk) ?? { key: pk, costUsd: 0, tokens: 0 }
    byProject.set(pk, { ...p, costUsd: p.costUsd + e.costUsd, tokens: p.tokens + tk })
    const m = byModel.get(e.model) ?? { key: e.model, costUsd: 0, tokens: 0 }
    byModel.set(e.model, { ...m, costUsd: m.costUsd + e.costUsd, tokens: m.tokens + tk })
  }
  days.forEach((d, i) => (d.sessions = sessionSets[i].size))

  for (const c of inp.commits) {
    const i = idx.get(dayKey(c.t))
    if (i !== undefined && mine(c.project)) days[i].commits++
  }

  const totals: StatsTotals = {
    costUsd: 0, tokens: 0, sessions: 0, commits: 0, todosDone: 0, tasksDone: 0, tasksFailed: 0, turns: 0, runMs: 0,
    tools: 0, permissions: 0, pokes: 0, praises: 0
  }
  const hours = new Array<number>(24).fill(0)
  for (const e of inp.events) {
    const i = idx.get(dayKey(e.t))
    if (i === undefined || !mine(e.project)) continue
    const d = days[i]
    switch (e.kind) {
      case 'turn-start': d.turns++; totals.turns++; hours[new Date(e.t).getHours()]++; break
      case 'task-done': d.tasksDone++; break
      case 'task-failed': d.tasksFailed++; break
      case 'todo-done': d.todosDone++; break
      case 'tool': totals.tools++; break
      case 'permission': totals.permissions++; break
      case 'poke': totals.pokes++; break
      case 'praise': totals.praises++; break
      default: break
    }
  }
  for (const r of runPairs(inp.events.filter((e) => mine(e.project)))) {
    const i = idx.get(dayKey(r.end))
    if (i !== undefined) days[i].runMs += r.ms
  }
  for (const d of days) {
    totals.costUsd += d.costUsd
    totals.tokens += d.tokens
    totals.sessions += d.sessions
    totals.commits += d.commits
    totals.todosDone += d.todosDone
    totals.tasksDone += d.tasksDone
    totals.tasksFailed += d.tasksFailed
    totals.runMs += d.runMs
  }

  // Burn-down: today's open count, walked backwards undoing each day's adds and dones (approximate: only what the log saw).
  const delta = new Map<string, number>()
  for (const e of inp.events) {
    if (!mine(e.project)) continue
    if (e.kind === 'todo-add') delta.set(dayKey(e.t), (delta.get(dayKey(e.t)) ?? 0) + 1)
    else if (e.kind === 'todo-done') delta.set(dayKey(e.t), (delta.get(dayKey(e.t)) ?? 0) - 1)
  }
  const burndown: Array<{ day: string; open: number }> = []
  let open = inp.todoNow.open
  for (let i = keys.length - 1; i >= 0; i--) {
    burndown.unshift({ day: keys[i], open: Math.max(0, open) })
    open -= delta.get(keys[i]) ?? 0
  }

  const wm = new Map<string, WeekStats>()
  for (const d of days) {
    const wk = weekKey(d.day)
    const w = wm.get(wk) ?? { week: wk, commits: 0, sessions: 0, costUsd: 0 }
    wm.set(wk, { week: wk, commits: w.commits + d.commits, sessions: w.sessions + d.sessions, costUsd: w.costUsd + d.costUsd })
  }

  const today = days[days.length - 1]
  const earlier = days.slice(0, -1).map((d) => d.costUsd)
  const best = Math.max(0, ...earlier)
  const used = earlier.filter((c) => c > 0)
  const mean = used.length ? used.reduce((a, b) => a + b, 0) / used.length : 0
  const notable: StatsData['notable'] =
    today.costUsd > 0 && used.length >= 3 && today.costUsd > best
      ? 'record'
      : today.costUsd >= 1 && used.length >= 3 && today.costUsd > mean * 3
        ? 'spike'
        : null

  const hasData =
    totals.costUsd > 0 || totals.tokens > 0 || totals.commits > 0 || totals.turns > 0 ||
    totals.tasksDone + totals.tasksFailed > 0 || totals.todosDone > 0

  return {
    request: req,
    days,
    weeks: [...wm.values()],
    totals,
    byProject: sortSlices(byProject),
    byModel: sortSlices(byModel),
    hours,
    todo: { ...inp.todoNow, burndown },
    files: inp.files,
    notable,
    hasData
  }
}

/** Todos that were added / newly done between two versions of a doc (counts only, text is never looked at again). */
export function todoChanges(before: NoteDoc, after: NoteDoc): { added: number; done: number } {
  const was = new Map(before.todos.map((t) => [t.id, t.done]))
  let added = 0
  let done = 0
  for (const t of after.todos) {
    const w = was.get(t.id)
    if (w === undefined) {
      added++
      if (t.done) done++
    } else if (!w && t.done) done++
  }
  return { added, done }
}
