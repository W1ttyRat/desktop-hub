import { describe, expect, it } from 'vitest'
import { Glitch } from './glitch'

describe('Glitch', () => {
  it('starts inactive, spikes on trigger and decays within half a second', () => {
    const g = new Glitch(() => 0.5)
    expect(g.active).toBe(false)
    g.trigger()
    expect(g.active).toBe(true)
    g.update(0.5, false)
    expect(g.active).toBe(false)
  })

  it('fires idle bursts only when idle is allowed', () => {
    const g = new Glitch(() => 0) // next idle burst in 6 s
    g.update(7, false)
    expect(g.active).toBe(false)
    g.update(7, true)
    expect(g.active).toBe(true)
  })

  it('makes bounded slices that scale with the level', () => {
    const g = new Glitch(() => 1)
    g.trigger(1)
    for (const s of g.slices()) {
      expect(s.y).toBeGreaterThanOrEqual(0)
      expect(s.y + s.h).toBeLessThanOrEqual(1)
      expect(Math.abs(s.dx)).toBeLessThanOrEqual(0.06)
    }
  })
})
