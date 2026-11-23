import { describe, expect, it } from 'vitest'
import { POSES } from './pose'
import { BONES, HIP_X, RigSmoother, hipHeight, lerpRig, rigFor, solveLimb, solveLegs } from './rig'

describe('rig keyframes', () => {
  it('is deterministic and finite for every pose', () => {
    for (const p of POSES) {
      const a = rigFor(p, 1.234)
      expect(rigFor(p, 1.234)).toEqual(a)
      expect(Object.values({ ...a.armL, ...a.armR, ...a.legL, ...a.legR, lean: a.lean }).every(Number.isFinite)).toBe(true)
    }
  })
  it('moves limbs (not just the body) in walk, run, wave and surprised', () => {
    const still = rigFor('stand', 0)
    expect(rigFor('walk', 0.1).legL.a).not.toBeCloseTo(still.legL.a)
    expect(rigFor('walk', 0.1).legL.a).toBeCloseTo(-rigFor('walk', 0.1).legR.a)
    expect(Math.abs(rigFor('run', 0.1).legL.a)).toBeGreaterThan(Math.abs(rigFor('walk', 0.1).legL.a) * 0 + 0.05)
    expect(rigFor('wave', 0).armR.a).toBeGreaterThan(2)
    expect(rigFor('surprised', 0.2).armL.a).toBeLessThan(-2)
  })
})

describe('interpolation', () => {
  it('lerpRig hits both ends and the midpoint', () => {
    const a = rigFor('stand', 0)
    const b = rigFor('wave', 0)
    expect(lerpRig(a, b, 0)).toEqual(a)
    expect(lerpRig(a, b, 1)).toEqual(b)
    expect(lerpRig(a, b, 0.5).armR.a).toBeCloseTo((a.armR.a + b.armR.a) / 2)
  })
  it('the smoother glides toward the target and settles', () => {
    const s = new RigSmoother(rigFor('stand', 0))
    const target = rigFor('surprised', 0.4)
    let prev = Math.abs(target.armR.a - s.current.armR.a)
    for (let i = 0; i < 5; i++) {
      s.update(target, 1 / 30)
      const d = Math.abs(target.armR.a - s.current.armR.a)
      expect(d).toBeLessThan(prev)
      prev = d
    }
    for (let i = 0; i < 60; i++) s.update(target, 1 / 30)
    expect(s.current.armR.a).toBeCloseTo(target.armR.a, 3)
  })
  it('a zero time step changes nothing', () => {
    const s = new RigSmoother(rigFor('stand', 0))
    const before = s.current
    expect(s.update(rigFor('run', 1), 0)).toEqual(before)
  })
})

describe('forward kinematics and feet anchoring', () => {
  it('keeps segment lengths', () => {
    const { mid, end } = solveLimb({ x: 1, y: 2 }, { a: 0.7, b: -1.1 }, 1.5, 1.4)
    expect(Math.hypot(mid.x - 1, mid.y - 2)).toBeCloseTo(1.5)
    expect(Math.hypot(end.x - mid.x, end.y - mid.y)).toBeCloseTo(1.4)
  })
  it('a straight leg hangs down', () => {
    const { end } = solveLimb({ x: 0, y: 0 }, { a: 0, b: 0 }, 1, 1)
    expect(end.x).toBeCloseTo(0)
    expect(end.y).toBeCloseTo(2)
  })
  it('standing is taller than sitting, and no pose puts the hip below the ground', () => {
    expect(hipHeight(rigFor('stand', 0))).toBeGreaterThan(hipHeight(rigFor('sit', 0)) + 0.3)
    for (const p of POSES) for (const t of [0, 0.3, 0.7, 1.1]) expect(hipHeight(rigFor(p, t))).toBeGreaterThan(BONES.boot)
  })
  it('the lowest sole is exactly the hip height (feet anchored)', () => {
    const r = rigFor('walk', 0.4)
    const { L, R } = solveLegs(r)
    expect(Math.max(L.ankle.y, R.ankle.y) + BONES.boot).toBeCloseTo(hipHeight(r))
    expect(L.ankle.x).toBeLessThan(HIP_X + BONES.thigh + BONES.shin)
  })
})

describe('slim Shard dimensions (phase 32)', () => {
  it('keeps the slim spec: head 1u, shoulders 1u, waist 0.6u, narrow decorations', async () => {
    const { SHARD_DIMS, SHOULDER, shardSilhouette } = await import('./rig')
    expect(SHARD_DIMS.head.w).toBe(1)
    expect(SHARD_DIMS.shoulders).toBe(1)
    expect(SHARD_DIMS.waist).toBeLessThan(SHARD_DIMS.shoulders * 0.65)
    expect(SHARD_DIMS.pauldrons).toBeLessThanOrEqual(1.3)
    expect(SHARD_DIMS.hair).toBeLessThanOrEqual(2.0)
    expect(SHARD_DIMS.thighTop).toBeGreaterThan(SHARD_DIMS.thighBottom)
    expect(SHARD_DIMS.thighBottom).toBeGreaterThan(SHARD_DIMS.shin)
    expect(SHOULDER.x).toBeGreaterThan(SHARD_DIMS.shoulders / 2)
    const s = shardSilhouette()
    expect(s.head.cy).toBeLessThan(s.torso.y0)
    expect(s.torso.y1).toBeCloseTo(s.legs.y0)
    expect(s.legs.x1 - s.legs.x0).toBeLessThan(s.torso.x1 - s.torso.x0)
    expect(s.legs.x1).toBeLessThan(1)
    expect(s.head.cy - s.head.ry).toBeGreaterThanOrEqual(0)
  })
})
