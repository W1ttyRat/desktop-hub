import { describe, expect, it } from 'vitest'
import {
  briefingSummary, buildBriefing, buildProject, DEFAULT_ROUTINES, isDue, MAX_SUBJECTS, parseCommits, sanitizeRoutines, sinceFor
} from './routines'

const on = { ...DEFAULT_ROUTINES, enabled: true }
// 2026-11-23 is a Monday, 2026-11-28 a Saturday.
const at = (d: string, hm: string): Date => new Date(`${d}T${hm}:00`)

describe('sanitizeRoutines', () => {
  it('falls back to defaults on junk', () => {
    expect(sanitizeRoutines(null)).toEqual(DEFAULT_ROUTINES)
    expect(sanitizeRoutines({ time: '25:99', enabled: 'x', lastRun: -3 })).toEqual(DEFAULT_ROUTINES)
    expect(sanitizeRoutines({ time: '07:30', enabled: true, lastRun: 5 })).toMatchObject({ time: '07:30', enabled: true, lastRun: 5 })
  })
})

describe('isDue', () => {
  it('is never due when disabled', () => {
    expect(isDue(DEFAULT_ROUTINES, at('2026-11-23', '12:00'))).toBe(false)
  })
  it('waits for the slot, then fires once', () => {
    expect(isDue(on, at('2026-11-23', '07:59'))).toBe(false)
    expect(isDue(on, at('2026-11-23', '08:00'))).toBe(true)
    const ran = { ...on, lastRun: at('2026-11-23', '08:01').getTime() }
    expect(isDue(ran, at('2026-11-23', '15:00'))).toBe(false)
    expect(isDue(ran, at('2026-11-24', '08:00'))).toBe(true)
  })
  it('catches up when the PC was off at the slot', () => {
    const yesterday = { ...on, lastRun: at('2026-11-22', '08:01').getTime() }
    expect(isDue(yesterday, at('2026-11-23', '13:00'))).toBe(true)
  })
  it('a manual run before the slot does not suppress the slot', () => {
    const early = { ...on, lastRun: at('2026-11-23', '06:00').getTime() }
    expect(isDue(early, at('2026-11-23', '08:05'))).toBe(true)
  })
  it('skips weekends when weekdays only', () => {
    expect(isDue(on, at('2026-11-28', '09:00'))).toBe(false)
    expect(isDue({ ...on, weekdaysOnly: false }, at('2026-11-28', '09:00'))).toBe(true)
  })
})

describe('sinceFor', () => {
  const now = at('2026-11-23', '08:00').getTime()
  it('uses 24h when never run, the last run otherwise, capped at 7 days', () => {
    expect(sinceFor(null, now)).toBe(now - 86_400_000)
    expect(sinceFor(now - 1000, now)).toBe(now - 1000)
    expect(sinceFor(now - 30 * 86_400_000, now)).toBe(now - 7 * 86_400_000)
  })
})

describe('briefing', () => {
  it('parses git log lines and ignores junk', () => {
    expect(parseCommits('abc123\tfix: a\ttab\r\n\nnot-a-commit\nd4e5\tsecond')).toEqual([
      { hash: 'abc123', subject: 'fix: a\ttab' },
      { hash: 'd4e5', subject: 'second' }
    ])
  })
  it('caps subjects but keeps the full count; drops quiet projects; busiest first', () => {
    const many = Array.from({ length: 9 }, (_, i) => ({ hash: `h${i}`, subject: `s${i}` }))
    const a = buildProject('a', '/a', many.slice(0, 2), 0)
    const b = buildProject('b', '/b', many, 3)
    const c = buildProject('c', '/c', [], 0)
    const d = buildProject('d', '/d', [], 4)
    expect(b.commits).toHaveLength(MAX_SUBJECTS)
    expect(b.count).toBe(9)
    const br = buildBriefing(2, 1, [a, c, b, d])
    expect(br.projects.map((p) => p.name)).toEqual(['b', 'a', 'd'])
    expect(br.totalCommits).toBe(11)
    expect(briefingSummary(br)).toBe('11 new commits in 2 projects, 2 with uncommitted changes.')
  })
  it('summarizes a quiet night and singular forms', () => {
    expect(briefingSummary(buildBriefing(2, 1, []))).toMatch(/Quiet night/)
    expect(briefingSummary(buildBriefing(2, 1, [buildProject('a', '/a', [{ hash: 'x', subject: 'y' }], 0)]))).toBe('1 new commit in 1 project.')
  })
})
