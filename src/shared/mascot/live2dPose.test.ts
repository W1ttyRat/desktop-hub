import { describe, expect, it } from 'vitest'
import { Live2dMotion } from './live2d'
import { lieFace, poseShow } from './live2dPose'
import { initialMascot } from './mascot'
import { moodFrame, zzzFx } from './mood'

const frame = (pose: string, calm = false) => ({ inputs: { ...initialMascot, pose: pose as never }, dragX: 0, dragY: 0, walk: 0, calm })
const play = (char: 'volt' | 'shard', pose: string, s: number, calm = false): Record<string, number> => {
  const m = new Live2dMotion(char)
  let out = m.step(frame(pose, calm), 1 / 60)
  for (let i = 1; i < s * 60; i++) out = m.step(frame(pose, calm), 1 / 60)
  return out
}

describe('poseShow', () => {
  it('floats and shakes when surprised', () => {
    const a = poseShow('surprised', 0.5, false)
    expect(a.motion?.dy).toBeLessThan(-0.04)
    const xs = [0.5, 0.55, 0.6, 0.65, 0.7, 0.75].map((e) => poseShow('surprised', e, false).motion?.dx ?? 0)
    expect(new Set(xs.map((x) => Math.sign(x))).size).toBeGreaterThan(1)
    expect(poseShow('surprised', 0.5, true).motion).toBeNull()
  })
  it('dances with the arms on opposite beats and moves the body', () => {
    const f = poseShow('dance', 0.3, false).face
    expect(Math.abs((f.armL ?? 0) - (f.armR ?? 0))).toBeGreaterThan(0.5)
    expect(poseShow('dance', 0.3, false).motion?.dy).toBeLessThan(0)
    expect(poseShow('dance', 0.3, true).face).toEqual({})
  })
  it('beams in and out, fading even in calm mode', () => {
    expect(poseShow('arrive', 0, true).alpha).toBe(0)
    expect(poseShow('arrive', 0.5, true).alpha).toBe(1)
    expect(poseShow('leave', 0, true).alpha).toBe(1)
    expect(poseShow('leave', 0.5, true).alpha).toBe(0)
    expect(poseShow('leave', 0.25, false).fx.length).toBeGreaterThan(0)
    expect(poseShow('leave', 0.25, true).fx).toEqual([])
    for (const pose of ['arrive', 'leave'] as const) expect(poseShow(pose, 0.1, true).motion).toEqual({ dy: 0, dx: 0, rot: 0, sx: 1, sy: 1 })
  })
  it('waves with the wrist and stretches with both arms', () => {
    const w = [0.4, 0.5, 0.6].map((e) => poseShow('wave', e, false).face.handR)
    expect(new Set(w).size).toBe(3)
    expect(poseShow('wave', 0.5, false).motion).toEqual({ dy: 0, dx: 0, rot: 0, sx: 1, sy: 1 })
    expect(poseShow('stretch', 1.5, false).face.armR).toBe(1)
    expect(poseShow('stand', 1, false)).toEqual({ face: {}, motion: null, alpha: 1, fx: [] })
  })
  it('swings the arms while lying down and a yawn on getting up', () => {
    expect(lieFace(0.5, true).mouth).toBeGreaterThan(0.4)
    expect(lieFace(0, true).armL).toBe(0)
  })
})

describe('Volt arms', () => {
  it('never bends the model shoulders, elbows or hand poses', () => {
    for (const pose of ['wave', 'stretch', 'arrive']) {
      const o = play('volt', pose, 1)
      expect(Object.keys(o).filter((k) => /^Param(Arm[LR][AB]|HandPose)/.test(k))).toEqual([])
    }
  })
  it('waves with the painted right arm only and keeps both wrists still otherwise', () => {
    const wave = play('volt', 'wave', 1)
    expect(wave.ParamArmWaveR).toBeGreaterThan(0.99)
    expect(wave.ParamArmWaveL).toBe(0)
    expect(wave.ParamHandR).not.toBe(0)
    const stretch = play('volt', 'stretch', 1)
    expect([stretch.ParamArmWaveL, stretch.ParamArmWaveR, Math.abs(stretch.ParamHandL), Math.abs(stretch.ParamHandR)]).toEqual([0, 0, 0, 0])
  })
  it('points and stretches with the painted arms, never in calm mode', () => {
    expect(play('volt', 'point', 1).ParamArmPointL).toBeGreaterThan(0.99)
    expect(play('volt', 'stretch', 2).ParamArmStretch).toBeGreaterThan(0.99)
    expect(play('volt', 'point', 1, true).ParamArmPointL).toBe(0)
    expect(play('volt', 'stretch', 2, true).ParamArmStretch).toBe(0)
    expect(play('shard', 'point', 1).ParamArmPointL).toBeUndefined()
  })
  it('hides the thinking and wave arms behind the point and stretch arms', () => {
    for (const [pose, s] of [['point', 1], ['stretch', 2]] as const) {
      const m = new Live2dMotion('volt')
      const f = { ...frame(pose), inputs: { ...initialMascot, pose, state: 'thinking' as const }, face: moodFrame('happy', 0, 1).face }
      let out = m.step(f, 1 / 60)
      for (let i = 1; i < s * 60; i++) out = m.step(f, 1 / 60)
      expect(out.ParamArmThinkL).toBeLessThan(0.01)
      expect(out.ParamArmWaveL).toBeLessThan(0.01)
    }
  })
  it('cheers with both painted arms', () => {
    const face = moodFrame('happy', 0, 1).face
    expect([face.waveL, face.waveR]).toEqual([1, 1])
  })
})

describe('mood arms', () => {
  it('worried tilts the brows and raises the hands, calm drops the arms only', () => {
    const f = moodFrame('worried', 0, 1.5).face
    expect(f.tilt).toBeLessThan(-0.5)
    expect(f.elbowL).toBeGreaterThan(0.5)
    const c = moodFrame('worried', 0, 1.5, true).face
    expect(c.elbowL).toBeUndefined()
    expect(c.tilt).toBeLessThan(0)
  })
  it('happy blushes and sad leans', () => {
    expect(moodFrame('happy', 1, 1.2).face.blush).toBeGreaterThan(0.5)
    expect(moodFrame('sad', 0, 2.5).face.lean).toBeGreaterThan(0.5)
  })
})

describe('zzz', () => {
  it('floats up and fades in and out', () => {
    const z = zzzFx(0)
    expect(z).toHaveLength(3)
    const low = zzzFx(0, true)
    expect(low.every((s, i) => s.x < z[i].x && s.y > z[i].y)).toBe(true)
    expect(zzzFx(1.5).every((s) => s.alpha >= 0 && s.alpha <= 1)).toBe(true)
  })
})

describe('mood face details', () => {
  const hold = (char: 'volt' | 'shard', mood: 'happy' | 'sad', at: number): Record<string, number> => {
    const m = new Live2dMotion(char)
    const f = { ...frame('stand'), face: moodFrame(mood, 0, at).face }
    let out = m.step(f, 1 / 60)
    for (let i = 0; i < 60; i++) out = m.step(f, 1 / 60)
    return out
  }
  it('smiles with the eyes when happy and cries when sad, Volt only', () => {
    expect(hold('volt', 'happy', 1).ParamEyeLSmile).toBeGreaterThan(0.8)
    expect(hold('volt', 'happy', 1).ParamBrowLForm).toBeGreaterThan(0.8)
    expect(hold('volt', 'sad', 3).ParamTear).toBeGreaterThan(0.8)
    expect(hold('volt', 'sad', 3).ParamBrowRForm).toBeLessThan(-0.5)
    expect(hold('shard', 'sad', 3).ParamTear).toBeUndefined()
  })
})
