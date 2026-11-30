import { describe, expect, it } from 'vitest'
import { CALM_MAX, MAX_SPEED, MIN_THROW, releaseVelocity, startBody, stepToss, type Body, type Field } from './toss'

const floor = { y: 1000, x0: 0, x1: 1920 }
const field = (over: Partial<Field> = {}): Field => ({ bounds: { x0: 0, x1: 1920, top: 0 }, surfaces: [floor], calm: false, ...over })

function fly(b: Body, f: Field, maxSteps = 600): { body: Body; landed: boolean; bounces: number; steps: number } {
  let steps = 0
  let bounces = 0
  for (; steps < maxSteps; steps++) {
    const r = stepToss(b, 0.016, f)
    b = r.body
    if (r.bounced) bounces++
    if (r.landed) return { body: b, landed: true, bounces, steps }
  }
  return { body: b, landed: false, bounces, steps }
}

describe('releaseVelocity', () => {
  it('measures the recent movement in px/s', () => {
    const v = releaseVelocity([
      { x: 0, y: 0, t: 0 },
      { x: 50, y: -20, t: 50 },
      { x: 100, y: -40, t: 100 }
    ])
    expect(v.vx).toBeCloseTo(1000, 0)
    expect(v.vy).toBeCloseTo(-400, 0)
  })
  it('ignores old samples, tiny movement and single samples', () => {
    expect(releaseVelocity([{ x: 0, y: 0, t: 0 }])).toEqual({ vx: 0, vy: 0 })
    expect(releaseVelocity([{ x: 0, y: 0, t: 0 }, { x: 3, y: 0, t: 100 }])).toEqual({ vx: 0, vy: 0 })
    const v = releaseVelocity([{ x: 0, y: 0, t: 0 }, { x: 900, y: 0, t: 400 }, { x: 905, y: 0, t: 460 }])
    expect(Math.abs(v.vx)).toBeLessThan(MIN_THROW + 1) // only the last 120 ms count
  })
  it('clamps absurd speeds', () => {
    const v = releaseVelocity([{ x: 0, y: 0, t: 0 }, { x: 5000, y: 0, t: 20 }])
    expect(Math.hypot(v.vx, v.vy)).toBeCloseTo(MAX_SPEED, 3)
  })
})

describe('stepToss', () => {
  it('falls straight down onto the floor', () => {
    const r = fly({ x: 500, y: 200, vx: 0, vy: 0, bounces: 0, age: 0 }, field())
    expect(r.landed).toBe(true)
    expect(r.body.y).toBe(1000)
    expect(r.body.vy).toBe(0)
  })
  it('lands on a window edge above the floor', () => {
    const edge = { y: 600, x0: 400, x1: 900 }
    const r = fly({ x: 500, y: 200, vx: 0, vy: 0, bounces: 0, age: 0 }, field({ surfaces: [floor, edge] }))
    expect(r.body.y).toBe(600)
  })
  it('does not skip a thin edge at high speed', () => {
    const edge = { y: 600, x0: 0, x1: 1920 }
    const r = fly({ x: 500, y: 300, vx: 0, vy: 3200, bounces: 0, age: 0 }, field({ surfaces: [floor, edge] }))
    expect(r.body.y).toBe(600)
  })
  it('does not land while moving up through a surface', () => {
    const edge = { y: 600, x0: 0, x1: 1920 }
    const r = stepToss({ x: 500, y: 650, vx: 0, vy: -900, bounces: 0, age: 0 }, 0.016, field({ surfaces: [floor, edge] }))
    expect(r.landed).toBeNull()
  })
  it('bounces once off a side wall, then stops against it', () => {
    const r = fly({ x: 1800, y: 900, vx: 2500, vy: -200, bounces: 0, age: 0 }, field())
    expect(r.bounces).toBe(1)
    expect(r.body.x).toBeLessThan(1920)
    const wall = fly({ x: 1919, y: 500, vx: 2500, vy: 0, bounces: 1, age: 0 }, field())
    expect(wall.bounces).toBe(0)
    expect(wall.body.x).toBeLessThanOrEqual(1920)
  })
  it('never leaves the allowed area and always ends (safety stop)', () => {
    const r = fly({ x: 960, y: 500, vx: 3000, vy: -3000, bounces: 0, age: 0 }, field(), 2000)
    expect(r.landed).toBe(true)
    expect(r.body.x).toBeGreaterThanOrEqual(0)
    expect(r.body.x).toBeLessThanOrEqual(1920)
    expect(r.body.y).toBeGreaterThanOrEqual(0)
  })
})

describe('calm mode', () => {
  it('softens the throw to a short glide with no bounce and no upward flight', () => {
    const b = startBody({ x: 960, y: 500 }, { vx: 3000, vy: -2000 }, true)
    expect(Math.hypot(b.vx, b.vy)).toBeLessThanOrEqual(CALM_MAX)
    expect(b.vy).toBeGreaterThanOrEqual(0)
    const r = fly(b, field({ calm: true }))
    expect(r.landed).toBe(true)
    expect(r.bounces).toBe(0)
    expect(Math.abs(r.body.x - 960)).toBeLessThan(400)
  })
  it('a normal throw travels further than a calm one', () => {
    const v = { vx: 1500, vy: -600 }
    const far = fly(startBody({ x: 300, y: 600 }, v, false), field())
    const near = fly(startBody({ x: 300, y: 600 }, v, true), field({ calm: true }))
    expect(far.body.x - 300).toBeGreaterThan(near.body.x - 300)
  })
})
