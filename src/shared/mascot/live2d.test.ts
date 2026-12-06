import { describe, expect, it } from 'vitest'
import {
  BEAT_HZ,
  extraModels,
  lieMotion,
  figureBox,
  isLive2dCharacter,
  Live2dMotion,
  modelFor,
  placeFigure,
  placeModel,
  strideMotion,
  usesStrip,
  windowDrag,
  softLimit,
  PHYSICS_INPUTS,
  type Live2dFrame
} from './live2d'
import { ParamRecorder } from './paramRecorder'
import { initialMascot } from './mascot'
import { MOODS, MOOD_PERIOD, moodFrame } from './mood'
import { GROUND } from './rig'
import { PERCH_SEAT_FRAC, SHARD_AXIS_FRAC } from './sprites'

const frame = (p: Partial<Live2dFrame['inputs']> = {}, walk = 0): Live2dFrame => ({
  inputs: { ...initialMascot, ...p },
  dragX: 0,
  dragY: 0,
  walk
})
const run = (m: Live2dMotion, f: Live2dFrame, seconds: number): Record<string, number> => {
  let out = m.step(f, 1 / 60)
  for (let i = 1; i < seconds * 60; i++) out = m.step(f, 1 / 60)
  return out
}

describe('placement', () => {
  it('finds the opaque box and the middle of the feet', () => {
    const d = new Uint8ClampedArray(10 * 20 * 4)
    for (let y = 2; y < 18; y++) for (let x = 3; x < 7; x++) d[(y * 10 + x) * 4 + 3] = 255
    expect(figureBox(d, 10, 20)).toEqual({ left: 3, right: 7, top: 2, bottom: 18, feetX: 5 })
    expect(figureBox(new Uint8ClampedArray(16), 2, 2)).toBeNull()
  })
  it('puts the feet on the ground line and the axis, inside the canvas', () => {
    const boxes = [
      { left: 100, right: 500, top: 50, bottom: 1500, feetX: 300 },
      { left: 0, right: 2000, top: 0, bottom: 1000, feetX: 1000 }
    ]
    for (const box of boxes) {
      const p = placeFigure(box, 200, 310)
      expect(box.bottom * p.scale + p.y).toBeCloseTo(310 * GROUND)
      expect(box.feetX * p.scale + p.x).toBeCloseTo(200 * SHARD_AXIS_FRAC)
      expect(box.top * p.scale + p.y).toBeGreaterThanOrEqual(0)
      expect(box.left * p.scale + p.x).toBeGreaterThanOrEqual(-0.01)
      expect(box.right * p.scale + p.x).toBeLessThanOrEqual(200)
    }
  })
})

describe('rules', () => {
  it('Shard, Volt and Nyx have a model', () => {
    expect(['shard', 'volt', 'nyx', 'other'].map(isLive2dCharacter)).toEqual([true, true, true, false])
  })
  it('never uses a strip for walking, or for a clip without packed art', () => {
    expect(usesStrip('shard', 'walk', true, false)).toBe(false)
    expect(usesStrip('volt', 'perch_music', false, false)).toBe(false)
  })
  it.each(['shard', 'volt', 'nyx'] as const)('draws %s sleeping and lying with the standing model, never a strip', (char) => {
    for (const clip of ['sleep', 'laydown', 'laydown_sleep'] as const) {
      expect(modelFor(char, clip)).toBe(char)
      expect(usesStrip(char, clip, true, false)).toBe(false)
    }
  })
  it.each(['shard', 'volt', 'nyx'] as const)('keeps the perch strip for %s only until the seated model is ready', (char) => {
    expect(usesStrip(char, 'perch', true, false)).toBe(true)
    expect(usesStrip(char, 'perch', true, true)).toBe(false)
  })
})

describe('sitting', () => {
  it("draws both perch clips with the character's seated model", () => {
    expect(modelFor('shard', 'perch')).toBe('shard-sit')
    expect(modelFor('shard', 'perch_music')).toBe('shard-sit')
    expect(modelFor('volt', 'perch')).toBe('volt-sit')
    expect(modelFor('volt', 'perch_music')).toBe('volt-sit')
    expect(extraModels('shard')).toEqual(['shard-walk', 'shard-sit'])
    expect(extraModels('volt')).toEqual(['volt-walk', 'volt-sit'])
    expect(modelFor('nyx', 'perch')).toBe('nyx-sit')
    expect(modelFor('nyx', 'perch_music')).toBe('nyx-sit')
    expect(extraModels('nyx')).toEqual(['nyx-walk', 'nyx-sit'])
  })
  it("fits Volt's seated figure, legs included, between the canvas top and bottom", () => {
    // Bounds of the neutral `volt_sit` art.
    const box = { left: 26, right: 467, top: 23, bottom: 983, feetX: 245 }
    const p = placeModel('volt-sit', box, 200, 310)
    expect(640 * p.scale + p.y).toBeCloseTo(310 * PERCH_SEAT_FRAC)
    expect(box.top * p.scale + p.y).toBeGreaterThanOrEqual(0)
    expect(box.bottom * p.scale + p.y).toBeLessThanOrEqual(310)
    expect(box.left * p.scale + p.x).toBeGreaterThanOrEqual(0)
    expect(box.right * p.scale + p.x).toBeLessThanOrEqual(200)
  })
  it("fits Nyx's seated figure at the standing model's head size", () => {
    // Bounds of the neutral `nyx_front` and `nyx_sit` art.
    const box = { left: 31, right: 1607, top: 26, bottom: 2219, feetX: 799 }
    const p = placeModel('nyx-sit', box, 200, 310)
    expect(1550 * p.scale + p.y).toBeCloseTo(310 * PERCH_SEAT_FRAC)
    expect(p.scale / placeFigure({ ...box, bottom: 2431 }, 200, 310).scale).toBeCloseTo(1, 2)
    expect(box.top * p.scale + p.y).toBeGreaterThanOrEqual(0)
    expect(box.bottom * p.scale + p.y).toBeLessThanOrEqual(310)
    // Half a pixel of slack for the left tail.
    expect(box.left * p.scale + p.x).toBeGreaterThanOrEqual(-0.5)
    expect(box.right * p.scale + p.x).toBeLessThanOrEqual(200)
  })
  it('puts the seat on the perch line without growing the shorter figure', () => {
    const box = { left: 10, right: 550, top: 40, bottom: 1290, feetX: 308 }
    const p = placeModel('shard-sit', box, 200, 310)
    expect(871 * p.scale + p.y).toBeCloseTo(310 * PERCH_SEAT_FRAC)
    expect(308 * p.scale + p.x).toBeCloseTo(200 * SHARD_AXIS_FRAC)
    expect((box.bottom - box.top) * p.scale).toBeLessThan(310 * 0.8)
    expect(box.top * p.scale + p.y).toBeGreaterThanOrEqual(0)
    expect(box.bottom * p.scale + p.y).toBeLessThanOrEqual(310)
    expect(placeModel('shard', box, 200, 310)).toEqual(placeFigure(box, 200, 310))
  })
  it('swings the legs gently, fully with music, and not at all when not sitting', () => {
    const peak = (sit?: 'perch' | 'perch_music'): number => {
      const m = new Live2dMotion('shard', () => 1)
      return Math.max(...Array.from({ length: 400 }, () => Math.abs(m.step({ ...frame(), sit }, 1 / 60).ParamLegSwing)))
    }
    expect(peak()).toBe(0)
    expect(peak('perch')).toBeCloseTo(0.45, 1)
    expect(peak('perch_music')).toBeGreaterThan(0.98)
  })
  it('dips the head and kicks the other leg on every beat', () => {
    const m = new Live2dMotion('shard', () => 1)
    const beatFrame = { ...frame(), sit: 'perch_music' as const }
    const dt = 1 / BEAT_HZ / 20
    const out = Array.from({ length: 40 }, () => m.step(beatFrame, dt))
    // Steps 20 and 40 are whole beats, step 10 lies between two.
    expect(out[19].ParamLegSwing).toBeCloseTo(-1)
    expect(out[39].ParamLegSwing).toBeCloseTo(1)
    expect(out[19].ParamAngleY).toBeLessThan(out[9].ParamAngleY - 10)
  })
})

describe('lying down', () => {
  const fig = { left: 90, right: 80, height: 290 }
  const [width, size, feet] = [200, 310, 92]
  /** Bounds of the figure box after the motion, canvas px. */
  const bounds = (lie: number): { minX: number; maxX: number; minY: number; maxY: number } => {
    const m = lieMotion(lie, fig, width, size, feet)
    const pts = [-fig.left, fig.right].flatMap((x) =>
      [-fig.height, 0].map((y) => ({
        x: feet + m.dx * size + (x * m.sx * Math.cos(m.rot) - y * m.sy * Math.sin(m.rot)),
        y: size * GROUND + m.dy * size + (x * m.sx * Math.sin(m.rot) + y * m.sy * Math.cos(m.rot))
      }))
    )
    const xs = pts.map((p) => p.x)
    const ys = pts.map((p) => p.y)
    return { minX: Math.min(...xs), maxX: Math.max(...xs), minY: Math.min(...ys), maxY: Math.max(...ys) }
  }
  it('leaves a standing figure alone', () => {
    expect(lieMotion(0, fig, width, size, feet)).toEqual({ dx: 0, dy: 0, rot: 0, sx: 1, sy: 1 })
    expect(lieMotion(0.001, fig, width, size, feet).sx).toBeCloseTo(1, 2)
  })
  it('stays inside the canvas and above the ground all the way down', () => {
    for (let i = 0; i <= 20; i++) {
      const b = bounds(i / 20)
      expect(b.minX).toBeGreaterThanOrEqual(-0.01)
      expect(b.maxX).toBeLessThanOrEqual(width + 0.01)
      expect(b.minY).toBeGreaterThanOrEqual(0)
      expect(b.maxY).toBeLessThanOrEqual(size * GROUND + 0.01)
    }
  })
  it('ends flat on the ground line, in the middle', () => {
    const b = bounds(1)
    expect(b.maxY).toBeCloseTo(size * GROUND)
    expect((b.minX + b.maxX) / 2).toBeCloseTo(width / 2)
    expect(b.maxX - b.minX).toBeCloseTo(width * 0.98)
  })
  it('lies down within the laydown clip and gets up within the wake clip', () => {
    const m = new Live2dMotion('shard', () => 1)
    run(m, frame({ pose: 'laydown' }), 0.35)
    expect(m.lie).toBeGreaterThan(0.2)
    expect(m.lie).toBeLessThan(0.8)
    run(m, frame({ pose: 'laydown' }), 0.65)
    expect(m.lie).toBe(1)
    run(m, frame({ pose: 'laydown_sleep' }), 0.2)
    expect(m.lie).toBe(1)
    run(m, frame(), 0.75)
    expect(m.lie).toBe(0)
  })
})

describe('windowDrag', () => {
  const from = { x: 100, y: 100 }
  const to = { x: 700, y: 90 }
  it('passes on movement between two drawn frames', () => {
    expect(windowDrag(from, to, 1 / 30, false)).toEqual({ dragX: 600, dragY: -10 })
  })
  it('ignores zap jumps and movement made while the figure was not drawn', () => {
    expect(windowDrag(from, to, 1 / 30, true)).toEqual({ dragX: 0, dragY: 0 })
    expect(windowDrag(from, to, 2, false)).toEqual({ dragX: 0, dragY: 0 })
  })
})

describe('Live2dMotion', () => {
  it('looks where told, mirrored when facing left, within each rig limit', () => {
    expect(run(new Live2dMotion('shard', () => 1), frame({ lookX: 1 }), 2).ParamEyeBallX).toBeCloseTo(0.7, 1)
    expect(run(new Live2dMotion('shard', () => 1), frame({ lookX: 1, facing: -1 }), 2).ParamEyeBallX).toBeCloseTo(-0.7, 1)
    expect(run(new Live2dMotion('volt', () => 1), frame({ lookX: 5 }), 2).ParamAngleX).toBeLessThanOrEqual(17)
    expect(run(new Live2dMotion('shard', () => 1), frame({ lookY: 1 }), 2).ParamAngleY).toBeLessThan(0)
  })
  it('blinks on the trigger and opens again', () => {
    const m = new Live2dMotion('shard', () => 1)
    expect(m.step(frame(), 1 / 60).ParamEyeLOpen).toBe(1)
    expect(m.step(frame({ blink: 1 }), 1 / 60).ParamEyeLOpen).toBe(0)
    expect(run(m, frame({ blink: 1 }), 0.3).ParamEyeLOpen).toBe(1)
  })
  it('keeps the eyes shut while sleeping', () => {
    expect(run(new Live2dMotion('volt'), frame({ state: 'sleeping' }), 1).ParamEyeROpen).toBe(0)
    expect(run(new Live2dMotion('shard'), frame({ pose: 'laydown_sleep' }), 1).ParamEyeLOpen).toBe(0)
  })
  it('hangs the head and breathes slower asleep, without a jump when it falls asleep', () => {
    const m = new Live2dMotion('shard', () => 1)
    const dt = 1 / 60
    let prev = run(m, frame(), 1.3).ParamBreath
    /** Breaths (peaks) in a minute; also checks that no frame jumps. */
    const peaks = (f: Live2dFrame): number => {
      let rising = true
      let count = 0
      for (let i = 0; i < 3600; i++) {
        const b = m.step(f, dt).ParamBreath
        expect(Math.abs(b - prev)).toBeLessThan(0.03)
        if (rising && b < prev) count++
        rising = b > prev
        prev = b
      }
      return count
    }
    const awake = peaks(frame())
    expect(peaks(frame({ pose: 'sleep' }))).toBeLessThan(awake * 0.7)
    expect(run(m, frame({ pose: 'sleep' }), 1).ParamAngleY).toBeLessThan(-10)
  })
  it('keeps the sleeping head of nyx above the dip that shows her crown rim', () => {
    const m = new Live2dMotion('nyx', () => 1)
    run(m, frame({ pose: 'sleep' }), 2)
    for (let i = 0; i < 480; i++) expect(m.step(frame({ pose: 'sleep' }), 1 / 60).ParamAngleY).toBeGreaterThan(-5.5)
  })
  it('opens the mouth for visemes only while talking', () => {
    const m = new Live2dMotion('shard')
    expect(run(m, frame({ isTalking: true, visemeIndex: 5 }), 0.3).ParamMouthOpenY).toBeGreaterThan(0.95)
    expect(run(m, frame({ visemeIndex: 5 }), 0.5).ParamMouthOpenY).toBeLessThan(0.01)
  })
  it('opens the mouth faster than it closes, without a jump', () => {
    const m = new Live2dMotion('shard')
    const open = m.step(frame({ isTalking: true, visemeIndex: 5 }), 0.035).ParamMouthOpenY
    expect(open).toBeGreaterThan(0.5)
    expect(open).toBeLessThan(1)
    run(m, frame({ isTalking: true, visemeIndex: 5 }), 0.3)
    const shut = m.step(frame({ isTalking: true, visemeIndex: 0 }), 0.035).ParamMouthOpenY
    expect(shut).toBeGreaterThan(open)
  })
  it('shapes the mouth by viseme', () => {
    const form = (v: number): number => run(new Live2dMotion('shard'), frame({ isTalking: true, visemeIndex: v }), 0.5).ParamMouthForm
    expect(form(6)).toBeGreaterThan(form(4))
  })
  it('gives the same hair motion at 30 and 60 fps', () => {
    const at = (fps: number): number => {
      const m = new Live2dMotion('shard', () => 1)
      let p = 0
      for (let i = 0; i < fps * 0.4; i++) p = m.step({ ...frame(), dragX: i === 0 ? 30 : 0 }, 1 / fps).ParamHairSide
      return p
    }
    expect(at(30)).toBeCloseTo(at(60), 1)
  })
  it('bends the hair softly towards its limit', () => {
    expect(softLimit(0.5)).toBe(0.5)
    expect(softLimit(3)).toBeLessThanOrEqual(1)
    expect(softLimit(1)).toBeLessThan(1)
    expect(softLimit(1.2)).toBeGreaterThan(softLimit(1))
  })
  it('smiles when happy and lowers the brows when worried', () => {
    expect(run(new Live2dMotion('shard'), frame({ state: 'happy' }), 1).ParamMouthForm).toBeGreaterThan(0.9)
    expect(run(new Live2dMotion('shard'), frame({ state: 'worried' }), 1).ParamBrowLY).toBeLessThan(-0.4)
  })
  it('raises the thinking arm only while thinking, eased', () => {
    const m = new Live2dMotion('volt')
    expect(run(m, frame(), 0.5).ParamArmThinkL).toBe(0)
    const first = m.step(frame({ state: 'thinking' }), 1 / 60).ParamArmThinkL
    expect(first).toBeGreaterThan(0)
    expect(first).toBeLessThan(0.5)
    expect(run(m, frame({ state: 'thinking' }), 1).ParamArmThinkL).toBeGreaterThan(0.99)
    expect(run(m, frame(), 1).ParamArmThinkL).toBeLessThan(0.01)
  })
  it('keeps every mood within the angles each rig was made for', () => {
    for (const [char, dip] of [['shard', 18], ['volt', 14], ['nyx', 5]] as const)
      for (const mood of MOODS)
        for (const variant of [0, 1]) {
          const m = new Live2dMotion(char, () => 1)
          for (let i = 0; i < MOOD_PERIOD[mood] * 60; i++) {
            const p = m.step({ ...frame({ lookY: 1 }), face: moodFrame(mood, variant, i / 60).face }, 1 / 60)
            // Looking down already goes past Nyx's dip; the mood must not add to it.
            expect(p.ParamAngleY).toBeGreaterThanOrEqual(Math.min(-dip, -18) - 0.01)
            expect(Math.abs(p.ParamEyeBallX)).toBeLessThanOrEqual(1)
          }
          const rest = new Live2dMotion(char, () => 1)
          for (let i = 0; i < MOOD_PERIOD[mood] * 60; i++)
            expect(rest.step({ ...frame(), face: moodFrame(mood, variant, i / 60).face }, 1 / 60).ParamAngleY).toBeGreaterThanOrEqual(-dip - 0.01)
        }
  })
  it('shuts the eyes and opens the mouth when a mood asks, and lets go after it', () => {
    const m = new Live2dMotion('shard', () => 1)
    const face = moodFrame('happy', 0, 0.5).face
    const during = run(m, { ...frame(), face }, 0.5)
    expect(during.ParamEyeLOpen).toBe(0)
    expect(during.ParamMouthOpenY).toBeGreaterThan(0.4)
    const after = run(m, frame(), 1)
    expect(after.ParamEyeLOpen).toBe(1)
    expect(after.ParamMouthOpenY).toBeCloseTo(0)
  })
  it('lets the springs off the limit soon after a drag stops', () => {
    const m = new Live2dMotion('shard', () => 1)
    run(m, { ...frame(), dragX: -400 }, 1)
    const p = run(m, frame(), 0.25)
    expect(Math.abs(p.ParamHairSide)).toBeLessThan(1)
    expect(Math.abs(p.ParamHairBack)).toBeLessThan(1)
  })
  it('keeps springs bounded under wild window drags', () => {
    const m = new Live2dMotion('shard')
    for (let i = 0; i < 300; i++) {
      const p = m.step({ ...frame(), dragX: i % 2 ? 900 : -900, dragY: 900 }, 1)
      for (const v of Object.values(p)) expect(Number.isFinite(v)).toBe(true)
      for (const v of [p.ParamHairSide, p.ParamHairFront, p.ParamHairBack]) expect(Math.abs(v)).toBeLessThanOrEqual(1)
    }
  })
})

describe('walking', () => {
  it('walks each character on its own second model', () => {
    expect(modelFor('shard', 'walk')).toBe('shard-walk')
    expect(modelFor('shard', 'idle')).toBe('shard')
    expect(modelFor('volt', 'walk')).toBe('volt-walk')
    expect(modelFor('volt', 'idle')).toBe('volt')
    expect(modelFor('nyx', 'walk')).toBe('nyx-walk')
    expect(modelFor('nyx', 'idle')).toBe('nyx')
  })
  it('swings longer legs less, so every character covers the same ground per stride', () => {
    const peak = (char: 'shard' | 'volt' | 'nyx', rate: number): number => {
      const m = new Live2dMotion(char, () => 1)
      return Math.max(...Array.from({ length: 120 }, () => m.step(frame({}, rate), 1 / 60).ParamWalk))
    }
    for (const rate of [1, 1.7]) {
      expect(peak('volt', rate) / peak('shard', rate)).toBeCloseTo(0.85, 1)
      expect(peak('nyx', rate) / peak('shard', rate)).toBeCloseTo(0.98, 1)
    }
  })
  it('stands still when not walking', () => {
    const out = run(new Live2dMotion('shard'), frame(), 1)
    expect(out.ParamWalk).toBe(0)
    expect(out.ParamStep).toBe(0)
  })
  it('swings the legs both ways and lifts the one going forward', () => {
    const m = new Live2dMotion('shard')
    let prev = m.step(frame({}, 1), 1 / 60)
    const swings: number[] = []
    for (let i = 0; i < 120; i++) {
      const out = m.step(frame({}, 1), 1 / 60)
      swings.push(out.ParamWalk)
      // Away from the turning points, the step has the sign of the swing's direction of travel.
      if (Math.abs(out.ParamStep) > 0.3) expect(Math.sign(out.ParamWalk - prev.ParamWalk)).toBe(Math.sign(out.ParamStep))
      prev = out
    }
    expect(Math.max(...swings)).toBeCloseTo(0.65, 1)
    expect(Math.min(...swings)).toBeCloseTo(-0.65, 1)
  })
  it('swings the legs fully only when running', () => {
    const m = new Live2dMotion('shard')
    const swings = Array.from({ length: 120 }, () => m.step(frame({}, 1.7), 1 / 60).ParamWalk)
    expect(Math.max(...swings)).toBeGreaterThan(0.95)
    expect(Math.min(...swings)).toBeLessThan(-0.95)
  })
  it('steps faster when running and starts again from the stance', () => {
    const walk = new Live2dMotion('shard')
    const sprint = new Live2dMotion('shard')
    walk.step(frame({}, 1), 0.05)
    sprint.step(frame({}, 1.7), 0.05)
    expect(sprint.stride).toBeCloseTo(walk.stride * 1.7)
    run(walk, frame(), 1)
    expect(walk.stride).toBe(0)
  })
  it('fades the walk out and blends walk to run without a jump', () => {
    const m = new Live2dMotion('shard')
    run(m, frame({}, 1), 1)
    let prev = m.step(frame({}, 1.7), 1 / 60).ParamWalk
    let jump = 0
    for (let i = 0; i < 30; i++) {
      const v = m.step(frame({}, 1.7), 1 / 60).ParamWalk
      jump = Math.max(jump, Math.abs(v - prev))
      prev = v
    }
    expect(jump).toBeLessThan(0.3)
    const stop = m.step(frame(), 1 / 60)
    expect(m.stride).toBeGreaterThan(0)
    expect(Math.abs(stop.ParamWalk - prev)).toBeLessThan(0.2)
    expect(run(m, frame(), 1).ParamWalk).toBe(0)
  })
  it('blends the leg swing from idle to the beat without a jump', () => {
    const m = new Live2dMotion('shard')
    run(m, { ...frame(), sit: 'perch' }, 1)
    let prev = m.step({ ...frame(), sit: 'perch_music' }, 1 / 60).ParamLegSwing
    let jump = 0
    for (let i = 0; i < 30; i++) {
      const v = m.step({ ...frame(), sit: 'perch_music' }, 1 / 60).ParamLegSwing
      jump = Math.max(jump, Math.abs(v - prev))
      prev = v
    }
    expect(jump).toBeLessThan(0.35)
  })
  it('only bobs the body of a walking model, highest as the legs pass', () => {
    expect(strideMotion(0)).toMatchObject({ dx: 0, rot: 0, sx: 1, sy: 1 })
    expect(strideMotion(0).dy).toBeLessThan(strideMotion(Math.PI / 2).dy)
  })
})

describe('blink ownership', () => {
  const blinks = (m: Live2dMotion, f: Live2dFrame, seconds: number): number => {
    let n = 0
    let shut = false
    for (let i = 0; i < seconds * 60; i++) {
      const closed = m.step(f, 1 / 60).ParamEyeLOpen === 0
      if (closed && !shut) n++
      shut = closed
    }
    return n
  }
  it('blinks a large gaze shift once, not repeatedly', () => {
    const m = new Live2dMotion('shard', () => 0.99)
    run(m, frame(), 0.5)
    expect(blinks(m, frame({ lookX: 1 }), 1)).toBe(1)
  })
  it('does not blink on a small gaze change', () => {
    const m = new Live2dMotion('shard', () => 0.99)
    run(m, frame(), 0.5)
    expect(blinks(m, frame({ lookX: 0.3 }), 1)).toBe(0)
  })
  it('a random double blink has a clear gap between the two', () => {
    const m = new Live2dMotion('shard', () => 0)
    // rand 0 always picks the double blink: closes, opens, closes again within a second.
    expect(blinks(m, frame(), 3)).toBeGreaterThanOrEqual(2)
  })
})

describe('parameter smoothness', () => {
  it('has no big value jumps across walk, sit, music and mood changes', () => {
    const rec = new ParamRecorder()
    const m = new Live2dMotion('shard', () => 0.99)
    const step = (f: Live2dFrame, seconds: number): void => {
      for (let i = 0; i < seconds * 60; i++) rec.record(m.step(f, 1 / 60))
    }
    step(frame(), 1)
    step(frame({}, 1), 1.5)
    step(frame(), 1)
    step({ ...frame(), sit: 'perch' }, 1.5)
    step({ ...frame(), sit: 'perch_music' }, 1.5)
    step(frame({ state: 'happy', emotion: 'happy' }), 1)
    step(frame({ state: 'worried', emotion: 'worried' }), 1)
    step(frame({ state: 'sleeping' }), 1.5)
    expect(rec.frames).toBeGreaterThan(500)
    // Baseline limits per parameter (angles are in degrees). Lowered by the smoothing in #44.
    const limit: Record<string, number> = { ParamAngleY: 5, ParamAngleZ: 2.5, ParamStep: 0.4, ParamLegSwing: 0.35, ParamWalk: 0.2, ParamBodyAngleX: 1 }
    for (const [name, jump] of Object.entries(rec.maxJump)) {
      if (name === 'ParamEyeLOpen' || name === 'ParamEyeROpen') continue
      expect(jump, name).toBeLessThan(limit[name] ?? 0.3)
    }
  })
})

describe('walking motion', () => {
  const range = (f: Live2dFrame, id: string, char: 'shard' | 'volt' = 'volt'): [number, number] => {
    const m = new Live2dMotion(char, () => 1)
    run(m, f, 1)
    const v = Array.from({ length: 120 }, () => m.step(f, 1 / 60)[id])
    return [Math.min(...v), Math.max(...v)]
  }
  it('sways the head and body with the stride, more when running', () => {
    const [lo, hi] = range(frame({}, 1), 'ParamBodyAngleZ')
    expect(hi - lo).toBeGreaterThan(1.5)
    const [rlo, rhi] = range(frame({}, 1.7), 'ParamBodyAngleZ')
    expect(rhi - rlo).toBeGreaterThan(hi - lo)
    expect(range(frame({}, 1), 'ParamBodyAngleX')[1]).toBeGreaterThan(1)
    expect(range(frame({}, 1), 'ParamAngleY')[0]).toBeLessThan(-0.5)
  })
  it('stands still when not walking and in calm mode, and stays inside the ranges', () => {
    expect(Math.abs(range(frame(), 'ParamBodyAngleX')[1])).toBe(0)
    expect(Math.abs(range({ ...frame({}, 1), calm: true }, 'ParamBodyAngleX')[1])).toBe(0)
    const [, b] = range(frame({}, 1.7), 'ParamBreath')
    expect(b).toBeLessThanOrEqual(1)
  })
  it('keeps the code front hair swing on Volt, at a lower size', () => {
    const f = frame({ lookX: 1 })
    expect(run(new Live2dMotion('volt', () => 1), f, 0.3)).toHaveProperty('ParamHairFront')
  })
})

describe('Volt deforming rig', () => {
  const opens = (char: 'shard' | 'volt'): number[] => {
    const m = new Live2dMotion(char, () => 0.99)
    run(m, frame(), 0.1)
    const out: number[] = []
    const f = frame({ blink: 1 })
    for (let i = 0; i < 20; i++) out.push(m.step(f, 1 / 60).ParamEyeLOpen)
    return out
  }
  it('blinks softly: closes fast, opens slower, 0.15 to 0.25 s in total', () => {
    const o = opens('volt')
    const low = o.indexOf(Math.min(...o))
    expect(Math.min(...o)).toBeLessThan(0.1)
    expect(o.some((v) => v > 0.1 && v < 0.9)).toBe(true)
    expect(low).toBeLessThan(o.length - low)
    const shut = o.filter((v) => v < 1).length / 60
    expect(shut).toBeGreaterThanOrEqual(0.15)
    expect(shut).toBeLessThanOrEqual(0.25)
  })
  it('keeps the snap blink for Shard', () => {
    expect(opens('shard').every((v) => v === 0 || v === 1)).toBe(true)
  })
  it('uses the negative mouth form when down, only for the deforming rig', () => {
    expect(run(new Live2dMotion('volt'), frame({ state: 'worried' }), 1).ParamMouthForm).toBeLessThan(-0.5)
    expect(run(new Live2dMotion('shard'), frame({ state: 'worried' }), 1).ParamMouthForm).toBeGreaterThanOrEqual(0)
  })
  it('leaves the hair to the model physics, but not for Shard', () => {
    expect(run(new Live2dMotion('volt'), frame(), 0.5)).not.toHaveProperty('ParamHairSide')
    expect(run(new Live2dMotion('shard'), frame(), 0.5)).toHaveProperty('ParamHairSide')
  })
  it('names the head and body angles as physics inputs, not the face', () => {
    expect(PHYSICS_INPUTS.has('ParamAngleX')).toBe(true)
    expect(PHYSICS_INPUTS.has('ParamEyeLOpen')).toBe(false)
  })
  it('never leaves the documented ranges', () => {
    const m = new Live2dMotion('volt', () => 0.5)
    for (const state of ['happy', 'worried', 'talking', 'sleeping'] as const) {
      const out = run(m, frame({ state, isTalking: true, visemeIndex: 4, lookX: 9, lookY: -9 }), 1)
      expect(out.ParamMouthForm).toBeGreaterThanOrEqual(-1)
      expect(out.ParamMouthForm).toBeLessThanOrEqual(1)
      expect(out.ParamMouthOpenY).toBeLessThanOrEqual(1)
      expect(Math.abs(out.ParamAngleX)).toBeLessThanOrEqual(30)
    }
  })
})
