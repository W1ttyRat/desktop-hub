import { describe, expect, it } from 'vitest'
import { POSES, isPose, poseTransform } from './pose'

describe('poseTransform', () => {
  it('every pose yields finite numbers over time', () => {
    for (const p of POSES) {
      for (let t = 0; t < 5; t += 0.37) {
        const x = poseTransform(p, t)
        for (const v of Object.values(x)) expect(Number.isFinite(v)).toBe(true)
        expect(x.sx).toBeGreaterThan(0.5)
        expect(x.sy).toBeGreaterThan(0.5)
      }
    }
  })
  it('stand is the identity; sit squashes; stretch grows', () => {
    expect(poseTransform('stand', 1)).toEqual({ dx: 0, dy: 0, rot: 0, sx: 1, sy: 1 })
    expect(poseTransform('sit', 0).sy).toBeLessThan(1)
    expect(poseTransform('stretch', Math.PI / 4.4).sy).toBeGreaterThan(1)
  })
  it('isPose validates', () => {
    expect(isPose('walk')).toBe(true)
    expect(isPose('fly')).toBe(false)
    expect(isPose(3)).toBe(false)
  })
})
