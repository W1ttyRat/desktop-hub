import { describe, expect, it } from 'vitest'
import { MicroScheduler, noise, skewedBreath } from './micro'

/** Seeded random numbers, so the schedule is repeatable. */
const seeded = (seed: number) => () => {
  seed = (seed * 16807) % 2147483647
  return seed / 2147483647
}

describe('noise', () => {
  it('stays within -1..1 and moves smoothly', () => {
    let prev = noise(0)
    for (let i = 1; i < 5000; i++) {
      const v = noise(i / 60)
      expect(Math.abs(v)).toBeLessThanOrEqual(1)
      expect(Math.abs(v - prev)).toBeLessThan(0.1)
      prev = v
    }
  })
  it('does not repeat with a short period and differs per seed', () => {
    expect(noise(10)).not.toBeCloseTo(noise(10 + 2 * Math.PI / 0.83), 3)
    expect(noise(5, 1)).not.toBe(noise(5, 2))
  })
})

describe('skewedBreath', () => {
  it('inhales faster than it exhales', () => {
    let peak = 0
    for (let p = 0; p < 2 * Math.PI; p += 0.01) if (skewedBreath(p) > skewedBreath(peak)) peak = p
    expect(peak).toBeLessThan(Math.PI / 2)
  })
})

describe('MicroScheduler', () => {
  const run = (calmFor: number, seed = 3) => {
    const s = new MicroScheduler(seeded(seed))
    const out: { t: number; moving: boolean }[] = []
    for (let i = 0; i < calmFor * 30; i++) {
      const f = s.step(1 / 30, true)
      out.push({ t: i / 30, moving: Object.keys(f.face).length > 0 || f.smile > 0 })
    }
    return out
  }

  it('is quiet at first and then plays gestures', () => {
    const o = run(120)
    expect(o.slice(0, 3 * 30).some((x) => x.moving)).toBe(false)
    expect(o.some((x) => x.moving)).toBe(true)
  })

  it('starts none while not idle', () => {
    const s = new MicroScheduler(seeded(1))
    for (let i = 0; i < 60 * 30; i++) {
      const f = s.step(1 / 30, false)
      expect(f.face).toEqual({})
    }
  })

  it('never repeats a gesture immediately', () => {
    const s = new MicroScheduler(seeded(7))
    const seen: string[] = []
    let prev: string | null = null
    for (let i = 0; i < 600 * 30; i++) {
      s.step(1 / 30, true)
      if (s.playing && s.playing !== prev) seen.push(s.playing)
      prev = s.playing
    }
    seen.forEach((id, i) => i > 0 && expect(id).not.toBe(seen[i - 1]))
    expect(seen.length).toBeGreaterThan(10)
    expect(new Set(seen).size).toBeGreaterThan(3)
  })

  it('a reaction cuts in and ends on its own', () => {
    const s = new MicroScheduler(seeded(2))
    s.react('pokeStartle')
    expect(Object.keys(s.step(0.1, false).face).length).toBeGreaterThan(0)
    let f = s.step(0.1, false)
    for (let i = 0; i < 30; i++) f = s.step(0.1, false)
    expect(f.face).toEqual({})
  })

  it('cancel drops the running gesture', () => {
    const s = new MicroScheduler(seeded(2))
    s.react('wake')
    s.step(0.5, false)
    s.cancel()
    expect(s.step(0.1, false).face).toEqual({})
  })
})
