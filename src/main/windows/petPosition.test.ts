import { describe, expect, it } from 'vitest'
import { clampPetPosition, defaultPetPosition, reanchorPet, strollTarget, STROLL_MAX } from './petPosition'

const A = { x: 0, y: 0, width: 1920, height: 1040 }
const B = { x: 1920, y: 0, width: 1280, height: 720 }
const S = 200

describe('clampPetPosition', () => {
  it('keeps a visible position', () => {
    expect(clampPetPosition({ x: 100, y: 100 }, S, [A, B], A)).toEqual({ x: 100, y: 100 })
  })
  it('keeps a position straddling two displays', () => {
    expect(clampPetPosition({ x: 1820, y: 100 }, S, [A, B], A)).toEqual({ x: 1820, y: 100 })
  })
  it('moves a pet from an unplugged monitor onto the remaining one', () => {
    expect(clampPetPosition({ x: 2500, y: 300 }, S, [A], A)).toEqual({ x: 1720, y: 300 })
  })
  it('clamps vertically too', () => {
    expect(clampPetPosition({ x: 100, y: 5000 }, S, [A], A)).toEqual({ x: 100, y: 840 })
  })
  it('falls back to the default corner with no displays', () => {
    expect(clampPetPosition({ x: 1, y: 1 }, S, [], A)).toEqual(defaultPetPosition(A, S))
  })
})

describe('strollTarget', () => {
  it('stays on the same height and inside the work area it is on', () => {
    for (let r1 = 0; r1 < 1; r1 += 0.1) {
      for (let r2 = 0; r2 < 1; r2 += 0.25) {
        const t = strollTarget({ x: 2100, y: 400 }, S, [A, B], A, r1, r2)
        expect(t.y).toBe(400)
        expect(t.x).toBeGreaterThanOrEqual(B.x)
        expect(t.x).toBeLessThanOrEqual(B.x + B.width - S)
        expect(Math.abs(t.x - 2100)).toBeLessThanOrEqual(STROLL_MAX)
      }
    }
  })
  it('turns around at a wall and always moves', () => {
    const right = strollTarget({ x: A.width - S, y: 800 }, S, [A], A, 0.9, 0.5)
    expect(right.x).toBeLessThan(A.width - S)
    const left = strollTarget({ x: 0, y: 800 }, S, [A], A, 0.1, 0.5)
    expect(left.x).toBeGreaterThan(0)
  })
})

describe('reanchorPet', () => {
  it('keeps the bottom centre when the size changes, assuming 360 for old saves', () => {
    expect(reanchorPet({ x: 100, y: 100 }, 280)).toEqual({ x: 140, y: 180 })
    expect(reanchorPet({ x: 140, y: 180, size: 280 }, 480)).toEqual({ x: 40, y: -20 })
  })
})
