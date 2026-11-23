import { describe, expect, it } from 'vitest'
import { areaPath, axis, donutArcs, fmtDay, fmtDuration, fmtMoney, fmtTokens, heatLevel, labelStep, linear, linePath, niceMax, seriesColor, ticks } from './scale'

describe('niceMax / ticks', () => {
  it('rounds up to 1, 2, 2.5, 5, 10 steps and guards zero', () => {
    expect(niceMax(0)).toBe(1)
    expect(niceMax(-3)).toBe(1)
    expect(niceMax(NaN)).toBe(1)
    expect(niceMax(0.7)).toBe(1)
    expect(niceMax(1.3)).toBe(2)
    expect(niceMax(2.4)).toBe(2.5)
    expect(niceMax(3.9)).toBe(5)
    expect(niceMax(7)).toBe(10)
    expect(niceMax(130)).toBe(200)
    expect(niceMax(0.03)).toBeCloseTo(0.05)
  })
  it('ticks start at 0 and end at the nice max', () => {
    expect(ticks(7, 2)).toEqual([0, 5, 10])
    expect(ticks(0, 4)).toEqual([0, 0.25, 0.5, 0.75, 1])
  })
})

describe('linear', () => {
  it('maps and survives a zero-width domain', () => {
    const s = linear(0, 10, 100, 200)
    expect(s(0)).toBe(100)
    expect(s(5)).toBe(150)
    expect(linear(3, 3, 7, 9)(3)).toBe(7)
    expect(linear(0, 1, 50, 0)(1)).toBe(0) // inverted range (SVG y axis)
  })
})

describe('paths', () => {
  it('builds line and area paths', () => {
    expect(linePath([[0, 1], [2, 3]])).toBe('M0.00 1.00 L2.00 3.00')
    expect(linePath([])).toBe('')
    expect(areaPath([[0, 1], [2, 3]], 10)).toBe('M0.00 1.00 L2.00 3.00 L2.00 10 L0.00 10 Z')
    expect(areaPath([], 10)).toBe('')
  })
})

describe('donutArcs', () => {
  it('gives nothing for no data', () => {
    expect(donutArcs([], 0, 0, 10, 5)).toEqual([])
    expect(donutArcs([0, 0], 0, 0, 10, 5)).toEqual([])
    expect(donutArcs([-1, 0], 0, 0, 10, 5)).toEqual([])
  })
  it('fractions add up to 1 and zero slices are skipped but keep their index', () => {
    const a = donutArcs([1, 0, 3], 50, 50, 40, 25)
    expect(a.map((x) => x.index)).toEqual([0, 2])
    expect(a.reduce((s, x) => s + x.fraction, 0)).toBeCloseTo(1)
    expect(a[1].fraction).toBeCloseTo(0.75)
    expect(a[0].path.startsWith('M50.00 10.00')).toBe(true) // starts at 12 o'clock
  })
  it('draws one full slice without a degenerate arc', () => {
    const a = donutArcs([5], 50, 50, 40, 25)
    expect(a).toHaveLength(1)
    expect(a[0].path).not.toContain('NaN')
    expect(a[0].path.match(/A/g)?.length).toBe(4)
  })
})

describe('heatLevel / labelStep / series', () => {
  it('levels', () => {
    expect(heatLevel(0, 10)).toBe(0)
    expect(heatLevel(1, 0)).toBe(0)
    expect(heatLevel(0.01, 10)).toBe(1)
    expect(heatLevel(3, 10)).toBe(2)
    expect(heatLevel(6, 10)).toBe(3)
    expect(heatLevel(10, 10)).toBe(4)
  })
  it('thins labels', () => {
    expect(labelStep(7, 7)).toBe(1)
    expect(labelStep(90, 8)).toBe(12)
    expect(labelStep(0, 0)).toBe(1)
  })
  it('series colors wrap', () => {
    expect(seriesColor(0)).toBe('var(--c0)')
    expect(seriesColor(6)).toBe('var(--c0)')
    expect(seriesColor(-1)).toBe('var(--c5)')
  })
})

describe('formats', () => {
  it('formats money, tokens, duration, day', () => {
    expect(fmtMoney(0.456)).toBe('$0.46')
    expect(fmtMoney(12.34)).toBe('$12.3')
    expect(fmtMoney(1234)).toBe('$1234')
    expect(fmtTokens(999)).toBe('999')
    expect(fmtTokens(1500)).toBe('1.5k')
    expect(fmtTokens(2_500_000)).toBe('2.5M')
    expect(fmtDuration(0)).toBe('0 min')
    expect(fmtDuration(20_000)).toBe('<1 min')
    expect(fmtDuration(125 * 60_000)).toBe('2 h 05 min')
    expect(fmtDay('2026-03-09')).toBe('Mar 9')
  })
})

describe('axis', () => {
  it('uses whole-number ticks for counts', () => {
    expect(axis(1, true).ticks).toEqual([0, 1])
    expect(axis(0, true).ticks).toEqual([0, 1])
    expect(axis(2.4, true).ticks).toEqual([0, 1, 2, 3])
    const a = axis(61, true)
    expect(a.top).toBe(100)
    expect(a.ticks.every(Number.isInteger)).toBe(true)
    expect(a.ticks[a.ticks.length - 1]).toBe(a.top)
  })
  it('matches ticks() for plain axes', () => {
    expect(axis(7).ticks).toEqual(ticks(7))
    expect(axis(7).top).toBe(10)
  })
})
