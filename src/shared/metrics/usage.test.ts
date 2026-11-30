import { describe, expect, it } from 'vitest'
import {
  addDelta, applyCumulative, groupUsage, modelsFromSdk, oneShotEntry, projectWeek, sanitizeEntries, sessionsUsage, usageCsv, weekKey, ZERO,
  type UsageEntry
} from './usage'

const n = (costUsd: number, inputTokens = 0, outputTokens = 0): typeof ZERO => ({ ...ZERO, costUsd, inputTokens, outputTokens })

describe('weekKey', () => {
  it('maps to Monday', () => {
    expect(weekKey('2026-11-23')).toBe('2026-11-23') // Monday
    expect(weekKey('2026-11-29')).toBe('2026-11-23') // Sunday
    expect(weekKey('2026-12-01')).toBe('2026-11-30')
    expect(weekKey('2026-01-01')).toBe('2025-12-29')
  })
})

describe('modelsFromSdk', () => {
  it('maps SDK names', () => {
    const m = modelsFromSdk({ a: { costUSD: 0.5, inputTokens: 1, outputTokens: 2, cacheReadInputTokens: 3, cacheCreationInputTokens: 4 } })
    expect(m.a).toEqual({ costUsd: 0.5, inputTokens: 1, outputTokens: 2, cacheReadTokens: 3, cacheWriteTokens: 4 })
    expect(modelsFromSdk(null)).toEqual({})
  })
})

describe('applyCumulative', () => {
  const snap = (day: string, cost: number, inp: number): Parameters<typeof applyCumulative>[1] => ({
    sessionId: 's1', project: 'C:\\p', day, models: { m: n(cost, inp) }
  })
  it('records only the increase across turns', () => {
    let e = applyCumulative([], snap('2026-11-23', 1, 10))
    e = applyCumulative(e, snap('2026-11-23', 1.5, 25))
    expect(e).toHaveLength(1)
    expect(e[0].costUsd).toBeCloseTo(1.5)
    expect(e[0].inputTokens).toBe(25)
  })
  it('splits a long session across days', () => {
    let e = applyCumulative([], snap('2026-11-23', 1, 10))
    e = applyCumulative(e, snap('2026-11-24', 3, 30))
    expect(e.map((x) => [x.day, x.costUsd])).toEqual([['2026-11-23', 1], ['2026-11-24', 2]])
  })
  it('does not double count a resumed session', () => {
    const e1 = applyCumulative([], snap('2026-11-23', 2, 20))
    const e2 = applyCumulative(e1, snap('2026-11-24', 2, 20))
    expect(e2).toEqual(e1)
  })
  it('counts a reset total whole', () => {
    const e1 = applyCumulative([], snap('2026-11-23', 5, 50))
    const e2 = applyCumulative(e1, snap('2026-11-23', 1, 5))
    expect(e2[0].costUsd).toBe(6)
  })
  it('tracks models separately and skips zero', () => {
    const e = applyCumulative([], { sessionId: 's', project: 'p', day: '2026-11-23', models: { a: n(1), b: n(2), c: n(0) } })
    expect(e.map((x) => x.model).sort()).toEqual(['a', 'b'])
  })
})

describe('one-shots', () => {
  it('accumulate into one hub entry per day/source/model', () => {
    let e: UsageEntry[] = []
    e = addDelta(e, oneShotEntry('persona', '2026-11-23', 'haiku', n(0.01, 5, 5)))
    e = addDelta(e, oneShotEntry('persona', '2026-11-23', 'haiku', n(0.02, 5, 5)))
    expect(e).toHaveLength(1)
    expect(e[0].costUsd).toBeCloseTo(0.03)
    expect(e[0].project).toBeNull()
  })
})

describe('grouping', () => {
  const entries: UsageEntry[] = [
    ...applyCumulative([], { sessionId: 'a', project: 'C:\\P1', day: '2026-11-23', models: { opus: n(3, 30), haiku: n(0.5, 5) } }),
    ...applyCumulative([], { sessionId: 'b', project: 'c:\\p1', day: '2026-11-25', models: { opus: n(1, 10) } }),
    ...applyCumulative([], { sessionId: 'c', project: 'C:\\P2', day: '2026-11-30', models: { opus: n(2, 20) } }),
    oneShotEntry('persona', '2026-11-30', 'haiku', n(0.1, 1))
  ]
  it('by project (case-insensitive) with hub row', () => {
    const g = groupUsage(entries, 'project')
    expect(g.map((x) => [x.key, +x.costUsd.toFixed(2)])).toEqual([['c:\\p1', 4.5], ['c:\\p2', 2], ['', 0.1]])
  })
  it('by day newest first, by week, by model', () => {
    expect(groupUsage(entries, 'day').map((x) => x.key)).toEqual(['2026-11-30', '2026-11-25', '2026-11-23'])
    expect(groupUsage(entries, 'week').map((x) => [x.key, +x.costUsd.toFixed(2)])).toEqual([['2026-11-30', 2.1], ['2026-11-23', 4.5]])
    expect(groupUsage(entries, 'model').map((x) => [x.key, +x.costUsd.toFixed(2)])).toEqual([['opus', 6], ['haiku', 0.6]])
  })
  it('session list sorts and ignores hub rows', () => {
    expect(sessionsUsage(entries, 'cost').map((s) => s.sessionId)).toEqual(['a', 'c', 'b'])
    expect(sessionsUsage(entries, 'date').map((s) => s.sessionId)).toEqual(['c', 'b', 'a'])
    expect(sessionsUsage(entries, 'cost')[0].costUsd).toBeCloseTo(3.5)
  })
  it('project week', () => {
    expect(projectWeek(entries, 'C:\\P1', '2026-11-27').costUsd).toBeCloseTo(4.5)
    expect(projectWeek(entries, 'C:\\P1', '2026-11-30').costUsd).toBe(0)
  })
})

describe('csv + sanitize', () => {
  it('escapes cells and uses hub for one-shots', () => {
    const csv = usageCsv([oneShotEntry('persona', '2026-11-23', 'haiku', n(0.5, 1)), { ...oneShotEntry('x', '2026-11-22', 'm,1', n(1)), project: 'C:\\a "b"' }])
    const lines = csv.trim().split('\r\n')
    expect(lines[0].startsWith('day,week_start,project')).toBe(true)
    expect(lines[1]).toContain('"C:\\a ""b"""')
    expect(lines[1]).toContain('"m,1"')
    expect(lines[2]).toContain(',hub,persona,')
  })
  it('drops junk', () => {
    expect(sanitizeEntries([{ id: 'x', day: 'bad', model: 'm' }, null, 5])).toEqual([])
    expect(sanitizeEntries('x')).toEqual([])
  })
})
