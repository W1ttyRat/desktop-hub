import { describe, expect, it } from 'vitest'
import {
  CALM_MIN_HOP_PERIOD,
  STUTTER_MIN_DIST,
  TIMING_CALM,
  TIMING_NORMAL,
  ZapFx,
  ZapRunner,
  clampToArea,
  hopPeriod,
  isMoveStyle,
  pickPattern,
  planHops
} from './zap'

const rnd = (v: number) => () => v
const A = { x: 0, y: 500 }
const B = { x: 800, y: 300 }

describe('ZapRunner sequencing', () => {
  it('runs out, gap, in with the specified timings and ends at the target', () => {
    const z = new ZapRunner(planHops(A, B, 'single', false, rnd(0)), rnd(0)) // gap = gapMin = 60 ms
    expect(z.view).toEqual({ phase: 'out', k: 0 })
    expect(z.at).toEqual(A)
    z.update(TIMING_NORMAL.out - 0.001)
    expect(z.view?.phase).toBe('out')
    expect(z.at).toEqual(A)
    z.update(0.002)
    expect(z.view?.phase).toBe('gap')
    expect(z.left).toEqual(A)
    expect(z.at).toEqual(B)
    expect(z.visible).toBe(false)
    z.update(TIMING_NORMAL.gapMin)
    expect(z.view?.phase).toBe('in')
    expect(z.visible).toBe(true)
    z.update(TIMING_NORMAL.in)
    expect(z.done).toBe(true)
    expect(z.view).toBeNull()
    expect(z.at).toEqual(B)
  })
  it('draws the gap from 60-150 ms', () => {
    for (const r of [0, 0.5, 0.999]) {
      const z = new ZapRunner(planHops(A, B, 'single', false, rnd(r)), rnd(r))
      z.update(TIMING_NORMAL.out + 0.0001)
      expect(z.view?.phase).toBe('gap')
      let t = 0.0001
      while (z.view?.phase === 'gap') {
        z.update(0.001)
        t += 0.001
      }
      expect(t).toBeGreaterThanOrEqual(0.06)
      expect(t).toBeLessThanOrEqual(0.152)
    }
  })
  it('handles a big dt across several beats', () => {
    const z = new ZapRunner(planHops(A, B, 'stutter', false, rnd(0.5)), rnd(0.5))
    z.update(10)
    expect(z.done).toBe(true)
    expect(z.at).toEqual(B)
  })
  it('refuses an empty plan', () => {
    expect(() => new ZapRunner([])).toThrow()
  })
})

describe('planHops', () => {
  it('stutters long hops with 2-3 micro-teleports then the real landing', () => {
    for (const r of [0, 0.99]) {
      const hops = planHops(A, B, 'stutter', false, rnd(r))
      expect(hops.length).toBeGreaterThanOrEqual(3)
      expect(hops.length).toBeLessThanOrEqual(4)
      expect(hops[hops.length - 1].to).toEqual(B)
      expect(hops[hops.length - 1].timing).toBe(TIMING_NORMAL)
      hops.slice(0, -1).forEach((h) => expect(h.timing.out).toBeLessThan(TIMING_NORMAL.out))
      for (let i = 1; i < hops.length; i++) expect(hops[i].from).toEqual(hops[i - 1].to)
    }
  })
  it('keeps short hops single; settle lands near the target with a micro-hop', () => {
    expect(planHops(A, { x: 100, y: 500 }, 'stutter', false, rnd(0.3))).toHaveLength(1)
    const s = planHops(A, B, 'settle', false, rnd(0.3))
    expect(s).toHaveLength(2)
    expect(s[1].to).toEqual(B)
    expect(Math.abs(s[0].to.x - B.x)).toBeGreaterThanOrEqual(10)
  })
  it('clamps intermediate points', () => {
    const hops = planHops(A, B, 'stutter', false, rnd(0.99), (x) => Math.min(x, 100))
    hops.slice(0, -1).forEach((h) => expect(h.to.x).toBeLessThanOrEqual(100))
  })
  it('picks a pattern by distance', () => {
    expect(pickPattern(STUTTER_MIN_DIST + 1, 0)).toBe('stutter')
    expect(pickPattern(50, 0.9)).toBe('single')
  })
})

describe('calm mode rate cap', () => {
  it('is single zaps only and one flash takes at least a third of a second', () => {
    for (const p of ['single', 'stutter', 'settle'] as const) {
      const hops = planHops(A, B, p, true, rnd(0.5))
      expect(hops).toHaveLength(1)
      expect(hops[0].timing).toBe(TIMING_CALM)
    }
    expect(hopPeriod(TIMING_CALM)).toBeGreaterThanOrEqual(CALM_MIN_HOP_PERIOD)
    expect(TIMING_CALM.out + TIMING_CALM.gapMin + TIMING_CALM.in).toBeGreaterThanOrEqual(CALM_MIN_HOP_PERIOD)
  })
})

describe('clampToArea', () => {
  it('keeps the box inside the work area', () => {
    const area = { x: 100, y: 0, width: 1000, height: 600 }
    expect(clampToArea({ x: -500, y: 900 }, 360, area)).toEqual({ x: 100, y: 240 })
    expect(clampToArea({ x: 5000, y: -9 }, 360, area)).toEqual({ x: 740, y: 0 })
  })
})

describe('ZapFx', () => {
  it('is silent when idle, fades out into a hold, and a reveal ends by itself', () => {
    const fx = new ZapFx()
    expect(fx.view).toBeNull()
    fx.play('out', 0.2)
    fx.update(0.1)
    expect(fx.view).toEqual({ phase: 'out', k: 0.5 })
    fx.update(0.2)
    expect(fx.view?.phase).toBe('gap')
    fx.update(5)
    expect(fx.view?.phase).toBe('gap')
    fx.play('in', 0.2)
    fx.update(0.25)
    expect(fx.view).toBeNull()
  })
})

describe('isMoveStyle', () => {
  it('accepts only the two styles', () => {
    expect(isMoveStyle('zap')).toBe(true)
    expect(isMoveStyle('smooth')).toBe(true)
    expect(isMoveStyle('fly')).toBe(false)
  })
})
