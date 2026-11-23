import { describe, expect, it } from 'vitest'
import { gazeFromCursor, quantizeGaze, sameGaze } from './gaze'

const pet = { x: 1000, y: 500, width: 200, height: 200 } // centre (1100, 600)

describe('gazeFromCursor', () => {
  it('is zero on the centre and points toward the cursor', () => {
    expect(gazeFromCursor({ x: 1100, y: 600 }, pet)).toEqual({ x: 0, y: 0, dist: 0 })
    const g = gazeFromCursor({ x: 1300, y: 500 }, pet, 400)
    expect(g.x).toBeCloseTo(0.5)
    expect(g.y).toBeCloseTo(-0.25)
  })
  it('clamps far away but keeps the true distance', () => {
    const g = gazeFromCursor({ x: -3000, y: 600 }, pet, 400)
    expect(g.x).toBe(-1)
    expect(g.dist).toBeGreaterThan(5)
  })
  it('works on a monitor left of the primary (negative coordinates)', () => {
    const p = { x: -1500, y: 100, width: 200, height: 200 }
    expect(gazeFromCursor({ x: -1400, y: 600 }, p, 400).y).toBe(1)
    expect(gazeFromCursor({ x: -1400, y: 200 }, p, 400).x).toBe(0)
  })
  it('quantizes so jitter compares equal', () => {
    const a = quantizeGaze(gazeFromCursor({ x: 1300, y: 600 }, pet))
    const b = quantizeGaze(gazeFromCursor({ x: 1300.4, y: 600 }, pet))
    expect(sameGaze(a, b)).toBe(true)
    expect(sameGaze(null, b)).toBe(false)
  })
})
