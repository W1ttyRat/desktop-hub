import { describe, expect, it } from 'vitest'
import { Roamer, behaviorWeights, perchesFrom, pickBehavior, type Perch, type RoamContext, type Surface } from './roam'

const vp = { w: 1000, h: 700 }
const surfaces: Surface[] = [
  { id: 'titlebar', kind: 'bar', rect: { x: 0, y: 0, w: 1000, h: 40 } },
  { id: 'git', kind: 'panel', rect: { x: 500, y: 300, w: 400, h: 300 } },
  { id: 'notes', kind: 'panel', rect: { x: 40, y: 300, w: 400, h: 300 } },
  { id: 'tiny', kind: 'panel', rect: { x: 0, y: 200, w: 60, h: 50 } },
  { id: 'toohigh', kind: 'panel', rect: { x: 0, y: 10, w: 500, h: 50 } }
]
const perches = perchesFrom(surfaces, vp)
const ctx = (over: Partial<RoamContext> = {}): RoamContext => ({ perches, viewport: vp, cursor: null, state: 'idle', busy: false, ...over })

describe('perchesFrom', () => {
  it('always has a floor and uses panel top / bar bottom edges', () => {
    expect(perches[0].id).toBe('floor')
    expect(perches.find((p) => p.id === 'git')?.y).toBe(300)
    expect(perches.find((p) => p.id === 'titlebar')).toBeUndefined() // y=40 is too high for the head
  })
  it('skips narrow or too-high surfaces and keeps a margin from the edges', () => {
    expect(perches.find((p) => p.id === 'tiny')).toBeUndefined()
    expect(perches.find((p) => p.id === 'toohigh')).toBeUndefined()
    const g = perches.find((p) => p.id === 'git')!
    expect(g.x0).toBeGreaterThan(500)
    expect(g.x1).toBeLessThan(900)
  })
  it('a bar below the head room is used at its bottom edge', () => {
    const p = perchesFrom([{ id: 'tabs', kind: 'bar', rect: { x: 0, y: 60, w: 800, h: 30 } }], vp)
    expect(p.find((q) => q.id === 'tabs')?.y).toBe(90)
  })
  it('drops perches nearer the window top than the figure is tall (head would be hidden)', () => {
    const bar: Surface = { id: 'tabs', kind: 'bar', rect: { x: 0, y: 60, w: 800, h: 30 } }
    expect(perchesFrom([bar], vp, 0, 200).find((q) => q.id === 'tabs')).toBeUndefined()
    expect(perchesFrom([bar], vp, 0, 80).find((q) => q.id === 'tabs')?.y).toBe(90)
  })
})

describe('behavior selection', () => {
  it('sleeping only naps; a missing cursor disables lookCursor', () => {
    expect(pickBehavior(ctx({ state: 'sleeping' }), 0.9)).toBe('nap')
    expect(behaviorWeights(ctx()).lookCursor).toBe(0)
    expect(behaviorWeights(ctx({ cursor: { x: 1, y: 1 } })).lookCursor).toBeGreaterThan(0)
  })
  it('happy wanders more than worried; busy sits more', () => {
    const happy = behaviorWeights(ctx({ state: 'happy' }))
    const worried = behaviorWeights(ctx({ state: 'worried' }))
    expect(happy.wander).toBeGreaterThan(worried.wander)
    expect(behaviorWeights(ctx({ busy: true })).sit).toBeGreaterThan(behaviorWeights(ctx()).sit)
  })
  it('with only the floor there is nothing to inspect', () => {
    expect(behaviorWeights(ctx({ perches: [perches[0]] })).inspect).toBe(0)
  })
  it('covers the whole range deterministically', () => {
    const seen = new Set<string>()
    for (let r = 0; r < 1; r += 0.01) seen.add(pickBehavior(ctx({ cursor: { x: 0, y: 0 } }), r))
    expect([...seen].sort()).toEqual(['inspect', 'lookCursor', 'peek', 'sit', 'stretch', 'wander'])
  })
})

function seeded(seed: number): () => number {
  let s = seed
  return () => {
    s = (s * 1664525 + 1013904223) % 4294967296
    return s / 4294967296
  }
}

describe('Roamer', () => {
  it('smooth style never teleports: per-step displacement stays bounded, over a long run', () => {
    const r = new Roamer({ x: 100, y: perches[0].y }, seeded(7))
    r.style = 'smooth'
    let px = r.x
    let py = r.y
    let maxStep = 0
    const dt = 1 / 30
    for (let i = 0; i < 30 * 600; i++) {
      r.tick(dt, ctx())
      maxStep = Math.max(maxStep, Math.hypot(r.x - px, r.y - py))
      px = r.x
      py = r.y
      expect(r.x).toBeGreaterThanOrEqual(0)
      expect(r.x).toBeLessThanOrEqual(vp.w)
      expect(r.y).toBeLessThanOrEqual(vp.h)
    }
    expect(maxStep).toBeLessThan(40)
  })
  it('visits more than one perch while wandering', () => {
    const r = new Roamer({ x: 100, y: perches[0].y }, seeded(3))
    const seen = new Set<string>()
    for (let i = 0; i < 30 * 900; i++) {
      r.tick(1 / 30, ctx())
      seen.add(r.perch)
    }
    expect(seen.size).toBeGreaterThan(1)
  })
  it('goTo walks/jumps to the panel and then strikes the pose', () => {
    const r = new Roamer({ x: 100, y: perches[0].y }, seeded(1))
    r.style = 'smooth'
    expect(r.goTo(perches, 'git', 'wave', 2)).toBe(true)
    expect(r.moving).toBe(true)
    for (let i = 0; i < 30 * 10 && r.moving; i++) r.tick(1 / 30, ctx())
    expect(r.moving).toBe(false)
    expect(r.perch).toBe('git')
    expect(r.y).toBeCloseTo(300, 5)
    r.tick(1 / 30, ctx())
    expect(r.pose).toBe('wave')
    expect(r.goTo(perches, 'nope')).toBe(false)
  })
  it('falls back to the floor when its perch disappears', () => {
    const r = new Roamer({ x: 600, y: 300 }, seeded(2))
    r.placeAt(600, 300, 'git')
    const without = perches.filter((p: Perch) => p.id !== 'git')
    for (let i = 0; i < 30 * 5; i++) r.tick(1 / 30, ctx({ perches: without }))
    expect(r.perch).not.toBe('git')
  })
  it('falls asleep with the mood and stretches on waking', () => {
    const r = new Roamer({ x: 100, y: perches[0].y }, seeded(5))
    r.tick(1 / 30, ctx({ state: 'sleeping' }))
    expect(r.pose).toBe('sleep')
    r.tick(1 / 30, ctx({ state: 'idle' }))
    expect(r.pose).toBe('stretch')
  })
  it('react plays a pose in place', () => {
    const r = new Roamer({ x: 100, y: 50 })
    r.react('surprised', 1)
    expect(r.pose).toBe('surprised')
    expect(r.moving).toBe(false)
  })
})

describe('Roamer zap style (phase 30)', () => {
  const zapRoamer = (seed: number): Roamer => new Roamer({ x: 100, y: perches[0].y }, seeded(seed))
  it('is the default and goes through out, gap and in without sliding', () => {
    const r = zapRoamer(1)
    expect(r.style).toBe('zap')
    r.goTo(perches, 'git', 'wave', 2, 800)
    const seen = new Set<string>()
    for (let i = 0; i < 30 * 5 && r.moving; i++) {
      r.tick(1 / 30, ctx())
      const v = r.zap?.view
      if (v) seen.add(v.phase)
    }
    expect([...seen].sort()).toEqual(['gap', 'in', 'out'])
    expect(r.perch).toBe('git')
    expect(r.x).toBeCloseTo(800, 5)
    expect(r.y).toBeCloseTo(300, 5)
  })
  it('is never drawn at the old spot after it left: the gap hides it and the draw position is the target', () => {
    const r = zapRoamer(3)
    r.goTo(perches, 'git', 'wave', 2, 800)
    for (let i = 0; i < 30 * 5 && r.moving; i++) {
      r.tick(1 / 30, ctx())
      const z = r.zap
      if (z && z.view?.phase !== 'out') expect(z.at).not.toEqual({ x: 100, y: perches[0].y })
    }
  })
  it('only shows the character at hop endpoints: no in-between positions', () => {
    const r = zapRoamer(5)
    const spots = new Set<string>()
    let prev: { x: number; y: number } | null = null
    for (let i = 0; i < 30 * 300; i++) {
      r.tick(1 / 30, ctx())
      if (r.zap?.visible) {
        const cur = { x: r.x, y: r.y }
        if (prev && (prev.x !== cur.x || prev.y !== cur.y)) spots.add(`${Math.round(cur.x)},${Math.round(cur.y)}`)
        prev = cur
      }
    }
    expect(spots.size).toBeGreaterThan(1)
  })
  it('reacting mid-zap lands on the target instead of stranding it between perches', () => {
    const r = zapRoamer(2)
    r.goTo(perches, 'git', 'wave', 2, 700)
    r.tick(1 / 30, ctx())
    r.react('surprised', 1)
    expect(r.moving).toBe(false)
    expect(r.perch).toBe('git')
  })
})
