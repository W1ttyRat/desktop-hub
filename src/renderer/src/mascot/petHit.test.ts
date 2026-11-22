import { describe, expect, it } from 'vitest'
import { isOverMascot } from './petHit'

describe('isOverMascot', () => {
  it('hits the center and misses the corners and edges', () => {
    expect(isOverMascot(100, 100, 200)).toBe(true)
    expect(isOverMascot(2, 2, 200)).toBe(false)
    expect(isOverMascot(0, 100, 200)).toBe(false)
    expect(isOverMascot(199, 199, 200)).toBe(false)
  })
  it('scales with the window size', () => {
    expect(isOverMascot(150, 150, 300)).toBe(true)
    expect(isOverMascot(150, 20, 300)).toBe(false)
  })
})
