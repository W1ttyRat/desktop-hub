import { describe, expect, it } from 'vitest'
import { clampPetPosition, defaultPetPosition } from './petPosition'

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
