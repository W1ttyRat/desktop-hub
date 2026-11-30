// Tests for the bond meter, the head-stroke detector and the pat effects.
import { describe, expect, it } from 'vitest'
import { BOND_GRACE_MS, BOND_MAX, PAT_GAP_MS, PatStroke, STROKE, addBond, bondLevel, bondPoints, isBondLevel, patFx, sanitizeBond } from './bond'

const DAY = 86_400_000
const NOW = 100 * DAY

describe('bond meter', () => {
  it('starts empty from junk and stays within bounds', () => {
    expect(sanitizeBond(null, NOW)).toEqual({ points: 0, at: NOW, patAt: 0 })
    expect(sanitizeBond({ points: 1e9, at: NOW + DAY }, NOW)).toMatchObject({ points: BOND_MAX, at: NOW })
    expect(addBond({ points: BOND_MAX, at: NOW, patAt: 0 }, 'session', NOW).points).toBe(BOND_MAX)
  })

  it('grows, but pats earn only once per gap', () => {
    const a = addBond(sanitizeBond(null, NOW), 'pat', NOW)
    const b = addBond(a, 'pat', NOW + 1000)
    expect(b.points).toBe(a.points)
    expect(addBond(b, 'pat', NOW + PAT_GAP_MS).points).toBeGreaterThan(b.points)
    expect(addBond(b, 'session', NOW + 2000).points).toBeGreaterThan(b.points)
  })

  it('decays only after the grace time and never below zero', () => {
    const e = { points: 100, at: NOW, patAt: 0 }
    expect(bondPoints(e, NOW + BOND_GRACE_MS)).toBe(100)
    expect(bondPoints(e, NOW + BOND_GRACE_MS + 2 * DAY)).toBe(84)
    expect(bondPoints(e, NOW + 400 * DAY)).toBe(0)
  })

  it('maps points to levels', () => {
    expect([0, 99, 100, 250, 500, 800, 1000].map(bondLevel)).toEqual([0, 0, 1, 2, 3, 4, 4])
    expect([0, 4, 5, 1.5, '1'].map(isBondLevel)).toEqual([true, true, false, false, false])
  })
})

describe('head stroke', () => {
  const stroke = (xs: number[], s = new PatStroke(), t0 = 0): number => xs.filter((x, i) => s.move(x, t0 + i * 100)).length

  it('needs back-and-forth movement', () => {
    expect(stroke([0, 10, 20, 30, 40, 50])).toBe(0)
    expect(stroke([0, 2, 0, 2, 0, 2])).toBe(0)
    expect(stroke([0, 20, 0, 20])).toBe(1)
  })

  it('ignores turns that are too slow, and waits before the next pat', () => {
    const slow = new PatStroke()
    expect([0, 20, 0, 20, 0].filter((x, i) => slow.move(x, i * STROKE.windowMs * 2)).length).toBe(0)
    expect(stroke([0, 20, 0, 20, 0, 20, 0, 20, 0])).toBe(1)
  })
})

describe('pat effects', () => {
  const count = (level: number): number => patFx(0.6, level).length

  it('unlock with the bond and end', () => {
    expect(count(0)).toBe(0)
    expect(count(2)).toBeGreaterThan(count(1))
    expect(patFx(0.6, 3).some((f) => f.shape === 'sparkle')).toBe(true)
    expect(patFx(5, 4)).toEqual([])
  })
})
