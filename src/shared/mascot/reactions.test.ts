import { beforeEach, describe, expect, it } from 'vitest'
import { GLOBAL_GAP, IMPORTANT_GAP, ReactionGate } from './reactions'

let t = 0
let g: ReactionGate
beforeEach(() => {
  t = 100_000
  g = new ReactionGate(
    {
      a: { cooldown: 10_000, priority: 'normal' },
      b: { cooldown: 10_000, priority: 'normal' },
      urgent: { cooldown: 0, priority: 'important' }
    },
    () => t
  )
})

describe('ReactionGate', () => {
  it('throttles the same reaction by its cooldown', () => {
    expect(g.allow('a')).toBe(true)
    t += 5000
    expect(g.allow('a')).toBe(false)
    t += 5001
    expect(g.allow('a')).toBe(true)
  })
  it('keeps a global gap between different normal reactions', () => {
    expect(g.allow('a')).toBe(true)
    t += GLOBAL_GAP - 1
    expect(g.allow('b')).toBe(false)
    t += 1
    expect(g.allow('b')).toBe(true)
  })
  it('lets important reactions skip the global gap but not rapid-fire', () => {
    expect(g.allow('a')).toBe(true)
    t += 10
    expect(g.allow('urgent')).toBe(true)
    t += IMPORTANT_GAP - 1
    expect(g.allow('urgent')).toBe(false)
    t += 1
    expect(g.allow('urgent')).toBe(true)
  })
  it('scales with the level and never throttles unknown names', () => {
    g.level = 'calm'
    expect(g.allow('a')).toBe(true)
    t += 15_000
    expect(g.allow('a')).toBe(false) // calm doubles the cooldown to 20 s
    g.level = 'lively'
    expect(g.allow('a')).toBe(true) // lively halves it to 5 s
    expect(g.allow('nope')).toBe(true)
    expect(g.allow('nope')).toBe(true)
  })
})
