process.env.TZ = 'America/New_York'
import { describe, expect, it } from 'vitest'
import { buildStats, lastDays, runPairs, todoChanges, type StatsInput } from './aggregate'
import type { StatEvent } from '@shared/metrics/stats'
import type { UsageEntry } from '@shared/metrics/usage'

const at = (y: number, m: number, d: number, h = 12, min = 0): number => new Date(y, m - 1, d, h, min).getTime()
const P = 'C:\\Users\\x\\Documents\\app'

const entry = (day: string, over: Partial<UsageEntry> = {}): UsageEntry => ({
  id: `${day}-${over.model ?? 'm'}-${over.sessionId ?? 's'}`, day, project: P, source: 'session', sessionId: 's1', model: 'opus',
  costUsd: 1, inputTokens: 10, outputTokens: 5, cacheReadTokens: 0, cacheWriteTokens: 0, ...over
})
const ev = (t: number, kind: StatEvent['kind'], project: string | null = P): StatEvent => ({ t, kind, project })
const base = (over: Partial<StatsInput> = {}): StatsInput => ({
  entries: [], events: [], commits: [], files: [], todoNow: { open: 0, done: 0 }, now: at(2026, 3, 10), req: { days: 7, project: null }, ...over
})

describe('lastDays', () => {
  it('is consecutive across the spring-forward change', () => {
    expect(lastDays(at(2026, 3, 10), 7)).toEqual(['2026-03-04', '2026-03-05', '2026-03-06', '2026-03-07', '2026-03-08', '2026-03-09', '2026-03-10'])
  })
  it('is consecutive across the fall-back change and a month edge', () => {
    expect(lastDays(at(2026, 11, 2), 3)).toEqual(['2026-10-31', '2026-11-01', '2026-11-02'])
    expect(lastDays(at(2026, 3, 2), 3)).toEqual(['2026-02-28', '2026-03-01', '2026-03-02'])
  })
  it('gives exactly 7/30/90 days', () => {
    for (const n of [7, 30, 90]) expect(new Set(lastDays(at(2026, 3, 10), n)).size).toBe(n)
  })
})

describe('buildStats', () => {
  it('handles empty input', () => {
    const s = buildStats(base())
    expect(s.days).toHaveLength(7)
    expect(s.hasData).toBe(false)
    expect(s.totals.costUsd).toBe(0)
    expect(s.hours).toHaveLength(24)
    expect(s.notable).toBeNull()
  })

  it('buckets cost, tokens and distinct sessions per day; ignores days outside the period', () => {
    const s = buildStats(base({
      entries: [
        entry('2026-03-10', { sessionId: 'a', model: 'opus' }),
        entry('2026-03-10', { sessionId: 'a', model: 'haiku', costUsd: 0.5 }),
        entry('2026-03-10', { sessionId: 'b' }),
        entry('2026-03-03', { sessionId: 'old' })
      ]
    }))
    const today = s.days[6]
    expect(today.costUsd).toBeCloseTo(2.5)
    expect(today.tokens).toBe(45)
    expect(today.sessions).toBe(2)
    expect(s.totals.sessions).toBe(2)
    expect(s.byModel.map((m) => m.key)).toEqual(['opus', 'haiku'])
  })

  it('counts commits in local-day buckets (late evening stays on its own day)', () => {
    const s = buildStats(base({ commits: [{ project: P, t: at(2026, 3, 9, 23, 59) }, { project: P, t: at(2026, 3, 10, 0, 1) }] }))
    expect(s.days[5].commits).toBe(1)
    expect(s.days[6].commits).toBe(1)
  })

  it('filters by project (case and trailing slash insensitive)', () => {
    const s = buildStats(base({
      req: { days: 7, project: P.toUpperCase() + '\\' },
      entries: [entry('2026-03-10'), entry('2026-03-10', { project: 'C:\\other', sessionId: 'z' })],
      commits: [{ project: 'C:\\other', t: at(2026, 3, 10) }]
    }))
    expect(s.totals.costUsd).toBe(1)
    expect(s.totals.commits).toBe(0)
  })

  it('puts turns in local hours and counts tools, permissions, pokes', () => {
    const s = buildStats(base({
      events: [ev(at(2026, 3, 10, 9, 5), 'turn-start'), ev(at(2026, 3, 10, 9, 50), 'turn-start'), ev(at(2026, 3, 9, 23, 0), 'turn-start'),
        ev(at(2026, 3, 10), 'tool'), ev(at(2026, 3, 10), 'permission'), ev(at(2026, 3, 10), 'poke', null)]
    }))
    expect(s.hours[9]).toBe(2)
    expect(s.hours[23]).toBe(1)
    expect([s.totals.tools, s.totals.permissions, s.totals.pokes]).toEqual([1, 1, 1])
  })

  it('burn-down walks back from today using adds and dones', () => {
    const s = buildStats(base({
      todoNow: { open: 4, done: 3 },
      events: [ev(at(2026, 3, 10), 'todo-done'), ev(at(2026, 3, 9), 'todo-add'), ev(at(2026, 3, 9), 'todo-add')]
    }))
    const open = s.todo.burndown.map((b) => b.open)
    expect(open[6]).toBe(4)
    expect(open[5]).toBe(5) // before today's done
    expect(open[4]).toBe(3) // before the two adds
    expect(s.totals.todosDone).toBe(1)
  })

  it('flags a record day only with enough history', () => {
    const e = (d: string, c: number): UsageEntry => entry(d, { costUsd: c, sessionId: d })
    const few = buildStats(base({ entries: [e('2026-03-10', 5), e('2026-03-09', 1)] }))
    expect(few.notable).toBeNull()
    const rec = buildStats(base({ entries: [e('2026-03-10', 5), e('2026-03-09', 1), e('2026-03-08', 2), e('2026-03-07', 1)] }))
    expect(rec.notable).toBe('record')
  })

  it('groups weeks from Monday', () => {
    const s = buildStats(base({ entries: [entry('2026-03-10')] }))
    expect(s.weeks.map((w) => w.week)).toEqual(['2026-03-02', '2026-03-09'].filter((w) => s.weeks.some((x) => x.week === w)))
    expect(s.weeks.at(-1)?.costUsd).toBe(1)
  })
})

describe('runPairs', () => {
  it('pairs start with the next end per project and drops absurd or unmatched ones', () => {
    const t = at(2026, 3, 10)
    const pairs = runPairs([
      ev(t, 'turn-start'), ev(t + 60_000, 'turn-end'),
      ev(t + 100_000, 'turn-end'), // no start
      ev(t + 200_000, 'turn-start'), ev(t + 200_000 + 7 * 3_600_000, 'turn-end') // too long
    ])
    expect(pairs).toEqual([{ end: t + 60_000, ms: 60_000 }])
  })
  it('keeps projects apart', () => {
    const t = at(2026, 3, 10)
    const pairs = runPairs([ev(t, 'turn-start', 'a'), ev(t + 10, 'turn-start', 'b'), ev(t + 50, 'turn-end', 'b'), ev(t + 90, 'turn-end', 'a')])
    expect(pairs.map((p) => p.ms).sort()).toEqual([40, 90])
  })
})

describe('todoChanges', () => {
  const doc = (todos: Array<[string, boolean]>): { notes: string; todos: Array<{ id: string; text: string; done: boolean }> } => ({
    notes: '', todos: todos.map(([id, done]) => ({ id, text: 'x', done }))
  })
  it('counts added and newly done only', () => {
    expect(todoChanges(doc([['a', false], ['b', true]]), doc([['a', true], ['b', true], ['c', false], ['d', true]]))).toEqual({ added: 2, done: 2 })
    expect(todoChanges(doc([['a', true]]), doc([['a', false]]))).toEqual({ added: 0, done: 0 })
    expect(todoChanges(doc([]), doc([]))).toEqual({ added: 0, done: 0 })
  })
})
