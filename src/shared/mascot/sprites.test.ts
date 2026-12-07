import { describe, expect, it } from 'vitest'
import { MASCOT_EMOTIONS, MASCOT_STATES } from './mascot'
import { POSES } from './pose'
import { CELL, CLIP_SPECS, ClipPlayback, clipEnded, clipFor, drawScale, frameAt, specOf } from './sprites'
import { KEY, parseColor, recolorPixel, recolorSmooth, themeKeys } from './recolor'

describe('clip manifest', () => {
  it('has unique names and one Smooth cell size', () => {
    expect(new Set(CLIP_SPECS.map((c) => c.name)).size).toBe(CLIP_SPECS.length)
    expect(CELL.smooth).toEqual({ w: 248, h: 384 })
  })
})

describe('frameAt / clipEnded', () => {
  const loop = { frames: 4, fps: 8, loop: true }
  const once = { frames: 4, fps: 8, loop: false }
  it('loops and holds', () => {
    expect(frameAt(loop, 0)).toBe(0)
    expect(frameAt(loop, 0.13)).toBe(1)
    expect(frameAt(loop, 0.5)).toBe(0)
    expect(frameAt(once, 5)).toBe(3)
    expect(frameAt(once, -1)).toBe(0)
  })
  it('only once-clips end', () => {
    expect(clipEnded(once, 0.4)).toBe(false)
    expect(clipEnded(once, 0.5)).toBe(true)
    expect(clipEnded(loop, 99)).toBe(false)
  })
})

describe('clipFor', () => {
  it('maps every state, emotion and pose to a known body clip', () => {
    for (const s of MASCOT_STATES)
      for (const e of MASCOT_EMOTIONS)
        for (const p of POSES) {
          const { clip, rate } = clipFor(s, e, p)
          expect(specOf(clip)).toBeDefined()
          expect(rate).toBeGreaterThan(0)
        }
  })
  it('priorities: sleep > pose > state > emotion', () => {
    expect(clipFor('sleeping', 'happy', 'walk').clip).toBe('sleep')
    expect(clipFor('happy', 'sad', 'walk').clip).toBe('walk')
    expect(clipFor('thinking', 'happy', 'stand').clip).toBe('think')
    expect(clipFor('idle', 'sad', 'stand').clip).toBe('sad')
    expect(clipFor('idle', 'neutral', 'sit').clip).toBe('idle')
    expect(clipFor('idle', 'neutral', 'point').clip).toBe('think')
    expect(clipFor('talking', 'neutral', 'run')).toEqual({ clip: 'walk', rate: 1.7 })
  })
})

describe('ClipPlayback', () => {
  it('plays wake once after sleep, then the target', () => {
    const pb = new ClipPlayback()
    pb.set('sleep', 1, 0)
    expect(pb.at(0.1).clip).toBe('sleep')
    pb.set('idle', 1, 1)
    expect(pb.at(1).clip).toBe('wake')
    pb.set('happy', 1, 1.1)
    const wake = specOf('wake')
    expect(pb.at(1 + wake.frames / wake.fps + 0.01).clip).toBe('happy')
  })
  it('restarts the clip on a change but not on the same clip', () => {
    const pb = new ClipPlayback()
    pb.set('walk', 1, 0)
    expect(pb.at(0.5).frame).toBeGreaterThan(0)
    pb.set('walk', 1, 0.5)
    expect(pb.at(0.5).frame).toBeGreaterThan(0)
    pb.set('idle', 1, 0.5)
    expect(pb.at(0.5).frame).toBe(0)
  })
})

describe('drawScale', () => {
  it('smooth scales freely, pixel uses whole device pixels', () => {
    expect(drawScale('smooth', 192, 1)).toBeCloseTo(0.5)
    for (const h of [120, 150, 190, 220, 240, 280, 300, 360, 380])
      for (const dpr of [1, 1.25, 1.5, 2]) {
        const k = drawScale('pixel', h, dpr) * dpr
        expect(k).toBeGreaterThanOrEqual(1 - 1e-9)
        expect(Math.abs(k - Math.round(k))).toBeLessThan(1e-9)
      }
  })
})

describe('recolor', () => {
  it('parses hex and rgba', () => {
    expect(parseColor('#a56bff')).toEqual({ r: 165, g: 107, b: 255 })
    expect(parseColor('rgba(165, 107, 255, 0.55)')).toEqual({ r: 165, g: 107, b: 255 })
    expect(parseColor('nope')).toEqual(KEY.primary)
  })
  it('smooth: full coverage gives the theme colour, partial alpha is normalised, none leaves it', () => {
    const t = themeKeys('#ff0000', '#00ff00', '#0000ff')
    const base = new Uint8ClampedArray([KEY.primary.r, KEY.primary.g, KEY.primary.b, 255, KEY.primary.r, KEY.primary.g, KEY.primary.b, 128, 10, 20, 30, 255])
    const mask = new Uint8ClampedArray([255, 0, 0, 255, 128, 0, 0, 255, 0, 0, 0, 255])
    recolorSmooth(base, mask, t)
    expect([...base.slice(0, 3)]).toEqual([255, 0, 0])
    expect(base[4]).toBeGreaterThan(250) // alpha 128 with coverage 128 = fully primary
    expect([...base.slice(8, 11)]).toEqual([10, 20, 30])
  })
  it('pixel: swaps exact palette matches only', () => {
    const t = themeKeys('#ff0000', '#00ff00', '#0000ff')
    const d = new Uint8ClampedArray([0, 190, 255, 255, 12, 10, 20, 255, 1, 2, 3, 255])
    recolorPixel(d, [{ rgb: [0, 190, 255], role: 'primary' }], t)
    expect([...d.slice(0, 3)]).toEqual([255, 0, 0])
    expect([...d.slice(4, 7)]).toEqual([12, 10, 20])
    expect([...d.slice(8, 11)]).toEqual([1, 2, 3])
  })
})

describe('phase 34 clips', () => {
  it('pet poses play the clip of the same name, even while the HUD mood is sleeping', async () => {
    const sp = await import('./sprites')
    for (const p of ['perch', 'perch_music', 'dangle', 'tossed', 'land', 'laydown', 'laydown_sleep', 'dance', 'arrive', 'leave'] as const) {
      expect(sp.clipFor('sleeping', 'sad', p)).toEqual({ clip: p, rate: 1 })
    }
  })
  it('lying asleep wakes with the wake clip, like sleeping', () => {
    const pb = new ClipPlayback()
    pb.set('laydown_sleep', 1, 0)
    pb.set('idle', 1, 1)
    expect(pb.at(1).clip).toBe('wake')
  })
  it('geometry: feet on the ground line and the seat above them; mirroring moves the axis', async () => {
    const sp = await import('./sprites')
    const a = sp.petGeo(360, 280, 1)
    const b = sp.petGeo(360, 280, -1)
    expect(a.seat.y).toBeLessThan(a.feet.y)
    expect(a.feet.y).toBeLessThan(360)
    expect(a.feet.x + b.feet.x).toBeCloseTo(360, 5)
  })
  it('every baked clip of every character is a known clip with the right frame count', async () => {
    const baked = (await import('../../../resources/mascot/baked.json')).default as { chars: Record<string, { clips: Record<string, number> }> }
    const known = new Set<string>(CLIP_SPECS.map((c) => c.name))
    expect(Object.keys(baked.chars).sort()).toEqual(['nyx', 'shard', 'volt'])
    for (const c of Object.values(baked.chars)) {
      for (const [name, frames] of Object.entries(c.clips)) {
        expect(known.has(name)).toBe(true)
        expect(frames).toBe(CLIP_SPECS.find((x) => x.name === name)?.frames)
      }
      expect(c.clips.idle).toBeGreaterThan(0)
    }
  })
})
