import { describe, expect, it } from 'vitest'
import { initialMascot } from './mascot'
import { CRYSTALS, MOOD_LEVEL, Signature, arcs, crystals, frameBounds, haloGlow, signatureMood, stillFrame, type ArcSpot } from './signature'

const run = (sig: Signature, inputs: Parameters<Signature['step']>[0], seconds: number): ReturnType<Signature['step']> => {
  let f = sig.step(inputs, 0.05)
  for (let t = 0.05; t < seconds; t += 0.05) f = sig.step(inputs, 0.05)
  return f
}

describe('signature effects', () => {
  it('reads the mood from state, emotion and pose', () => {
    expect(signatureMood(initialMascot)).toBe('idle')
    expect(signatureMood({ ...initialMascot, state: 'thinking' })).toBe('thinking')
    expect(signatureMood({ ...initialMascot, emotion: 'worried' })).toBe('worried')
    expect(signatureMood({ ...initialMascot, state: 'happy' })).toBe('happy')
    expect(signatureMood({ ...initialMascot, state: 'happy', pose: 'laydown_sleep' })).toBe('sleep')
  })

  it('is subtle in idle, stronger thinking and dim asleep', () => {
    const level = (patch: object): number => run(new Signature(), { ...initialMascot, ...patch }, 3).level
    expect(level({})).toBeCloseTo(MOOD_LEVEL.idle)
    expect(level({ state: 'thinking' })).toBeGreaterThan(0.7)
    expect(level({ state: 'sleeping' })).toBeLessThan(MOOD_LEVEL.idle)
  })

  it('boosts on a poke and wears off', () => {
    const sig = new Signature()
    run(sig, initialMascot, 1)
    const poked = { ...initialMascot, poke: 1 }
    expect(sig.step(poked, 0.05).level).toBeGreaterThan(0.9)
    expect(run(sig, poked, 4).level).toBeCloseTo(MOOD_LEVEL.idle)
  })

  it('boosts when a task finishes (turning happy), not for the first frame', () => {
    expect(new Signature().step({ ...initialMascot, state: 'happy', poke: 3 }, 0.05).level).toBeLessThan(0.5)
    const sig = new Signature()
    run(sig, initialMascot, 1)
    expect(sig.step({ ...initialMascot, state: 'happy' }, 0.05).level).toBeGreaterThan(0.9)
  })

  it('flickers only while worried', () => {
    const seen = (state: 'worried' | 'thinking'): Set<number> => {
      const sig = new Signature()
      return new Set(Array.from({ length: 100 }, () => sig.step({ ...initialMascot, state }, 0.05).flicker))
    }
    expect(seen('worried').size).toBe(2)
    expect([...seen('thinking')]).toEqual([1])
  })

  it('keeps the crystals within their orbit, some behind the figure', () => {
    const list = crystals(stillFrame('idle'), 0.2)
    expect(list).toHaveLength(CRYSTALS)
    for (const c of list) expect(Math.abs(c.dx)).toBeLessThanOrEqual(0.2)
    expect(new Set(list.map((c) => c.behind)).size).toBe(2)
  })

  it('finds a strip frame and the middle of its head', () => {
    // Two 4 x 8 frames; the second has a head on the left and a wider body below.
    const bits = new Uint8Array(64)
    const set = (x: number, y: number): void => void (bits[32 + y * 4 + x] = 1)
    set(0, 1)
    for (let x = 0; x < 4; x++) set(x, 6)
    expect(frameBounds(bits, 4, 8, 1)).toEqual({ left: 0, right: 4, top: 1, bottom: 7, headX: 0.5 })
    expect(frameBounds(bits, 4, 8, 0)).toBeNull()
  })

  it('draws arcs between neighbouring spots, more of them when strong', () => {
    const chains: ArcSpot[][] = [[[0, 0], [0.1, 0.1]]]
    const [arc] = arcs(stillFrame('idle'), chains)
    expect(arc.points[0]).toEqual([0, 0])
    expect(arc.points.at(-1)?.[0]).toBeCloseTo(0.1)
    // A slot is empty after its arc, so idle is mostly quiet.
    expect(arcs({ ...stillFrame('idle'), arc: 0.8 }, chains)).toHaveLength(0)
    expect(arcs({ ...stillFrame('thinking'), arc: 0.6 }, chains)).toHaveLength(1)
    expect(arcs(stillFrame('idle'), [])).toHaveLength(0)
  })

  it('glows brighter thinking than idle, and dimmest asleep', () => {
    expect(haloGlow(stillFrame('thinking'))).toBeGreaterThan(haloGlow(stillFrame('idle')))
    expect(haloGlow(stillFrame('sleep'))).toBeLessThan(haloGlow(stillFrame('idle')))
  })
})
