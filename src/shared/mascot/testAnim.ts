/** Phase 60: the animations the Mascot page can force by hand, and the inputs each one overrides. Pure and tested. */
import { EXPRESSIONS } from './expression'
import type { MascotInputs } from './mascot'
import type { Pose } from './pose'

export const TEST_ANIMS = [
  'idle', 'walk', 'run', 'wave', 'point', 'think', 'surprised', 'stretch', 'happy', 'worried', 'sad', ...EXPRESSIONS, 'sleep', 'wake',
  'perch', 'perch_music', 'dangle', 'tossed', 'land', 'laydown', 'laydown_sleep', 'dance', 'arrive', 'leave', 'watch', 'perch_watch'
] as const
export type TestAnim = (typeof TEST_ANIMS)[number]

export const isTestAnim = (v: unknown): v is TestAnim => typeof v === 'string' && (TEST_ANIMS as readonly string[]).includes(v)

export const TEST_ANIM_LABELS: Record<TestAnim, string> = {
  idle: 'stand',
  walk: 'walk',
  run: 'run',
  wave: 'wave',
  point: 'point',
  think: 'think',
  surprised: 'surprised',
  stretch: 'stretch',
  happy: 'happy',
  worried: 'worried',
  sad: 'sad',
  shy: 'shy',
  annoyed: 'annoyed',
  proud: 'proud',
  sleepy: 'sleepy',
  sleep: 'sleep',
  wake: 'wake up',
  perch: 'sit on an edge',
  perch_music: 'sit with music',
  dangle: 'held up',
  tossed: 'thrown',
  land: 'land',
  laydown: 'lie down',
  laydown_sleep: 'sleep lying down',
  dance: 'dance to music',
  arrive: 'appear',
  leave: 'disappear',
  watch: 'watch video',
  perch_watch: 'sit and watch'
}

/** `base` with the pose and mood replaced, so nothing else the mascot is doing shows through. */
export function applyTest(base: MascotInputs, anim: TestAnim): MascotInputs {
  const calm: MascotInputs = { ...base, state: 'idle', emotion: 'neutral', isTalking: false, visemeIndex: 0, pose: 'stand', expression: null }
  switch (anim) {
    case 'idle':
    case 'wake': // the clip player plays `wake` on its way out of sleep, see `leadIn`
      return calm
    case 'happy':
    case 'worried':
    case 'sad':
      return { ...calm, state: anim, emotion: anim }
    case 'shy':
    case 'annoyed':
    case 'proud':
    case 'sleepy':
      return { ...calm, expression: anim }
    case 'sleep':
      return { ...calm, state: 'sleeping', pose: 'sleep' }
    default:
      return { ...calm, pose: anim satisfies Pose }
  }
}

/** Shown briefly first: it restarts a play-once clip that is being tested again, and sleeps before waking up. */
export const leadIn = (anim: TestAnim): { anim: TestAnim; ms: number } =>
  anim === 'wake' ? { anim: 'sleep', ms: 900 } : { anim: 'idle', ms: 150 }
