/** Mascot inputs (Rive-compatible names) and the pure reducer that drives them. */

export const MASCOT_STATES = ['idle', 'thinking', 'talking', 'worried', 'happy', 'sad', 'sleeping'] as const
export type MascotState = (typeof MASCOT_STATES)[number]

export const MASCOT_EMOTIONS = ['neutral', 'happy', 'curious', 'worried', 'sad'] as const
export type MascotEmotion = (typeof MASCOT_EMOTIONS)[number]

export const VISEME_COUNT = 8

import type { Expression } from './expression'
import type { Facing, Pose } from './pose'
import { presetSizes, sanitizeSizes, type MascotSizes } from './rig'

/** Independent switches for the four reaction groups of phase 6. */
export interface MascotToggles {
  /** 6a: Claude activity (thinking, streaming, permission, done, error). */
  activity: boolean
  /** 6b: your interactions (eye-follow, poke, drag, petting). */
  interactions: boolean
  /** 6c: idle life (blinking, wandering, boredom, sleep). */
  idle: boolean
  /** 6d: system events (time of day, notifications, offline). */
  system: boolean
  /** Phase 24: cursor comes close to the pet. */
  petHover: boolean
  /** Phase 24: click on the pet. */
  petClick: boolean
  /** Phase 24: wake-up when the user returns after a long rest. */
  petWake: boolean
  /** Phase 26: the praise button / palette entry makes the mascot react. */
  praise: boolean
  /** Phase 27: the mascot walks around the HUD, notices what you do and may ask questions. */
  roam: boolean
}

export const defaultToggles: MascotToggles = { activity: true, interactions: true, idle: true, system: true, petHover: true, petClick: true, petWake: true, praise: true, roam: true }

/** Things the OS or app can tell the mascot about (6d). */
export type MascotSystemEvent = { type: 'notification' } | { type: 'briefing' } | { type: 'online'; value: boolean }

export interface MascotInputs {
  state: MascotState
  emotion: MascotEmotion
  isTalking: boolean
  /** Gaze, each in [-1, 1]. */
  lookX: number
  lookY: number
  /** Trigger counters: the renderer fires an animation whenever the count changes. */
  blink: number
  poke: number
  /** Phase 72: head pats, and the bond level at the last one (it picks the pat effects). */
  pat: number
  patLevel: number
  /** Mouth shape 0..VISEME_COUNT-1; 0 = closed. */
  visemeIndex: number
  /** Phase 27: body pose and facing (Rive ignores them). */
  pose: Pose
  facing: Facing
  /** Issue 49: a short face an app event puts on top (Live2D only). */
  expression: Expression | null
  /** Phase 58: character height in px per place; the HUD owns it and mirrors it to the pet. */
  sizes: MascotSizes
}

export type MascotAction =
  | { type: 'setState'; state: MascotState }
  | { type: 'setEmotion'; emotion: MascotEmotion }
  | { type: 'setTalking'; value: boolean }
  | { type: 'look'; x: number; y: number }
  | { type: 'blink' }
  | { type: 'poke' }
  | { type: 'pat'; level: number }
  | { type: 'viseme'; index: number }
  | { type: 'pose'; pose: Pose; facing?: Facing }
  | { type: 'sizes'; sizes: MascotSizes }
  | { type: 'expression'; expression: Expression | null }

export const initialMascot: MascotInputs = {
  state: 'idle',
  emotion: 'neutral',
  isTalking: false,
  lookX: 0,
  lookY: 0,
  blink: 0,
  poke: 0,
  pat: 0,
  patLevel: 0,
  visemeIndex: 0,
  pose: 'stand',
  facing: 1,
  expression: null,
  sizes: presetSizes('medium')
}

/** The emotion a state implies when it is set directly. */
const STATE_EMOTION: Partial<Record<MascotState, MascotEmotion>> = {
  idle: 'neutral',
  thinking: 'curious',
  talking: 'neutral',
  worried: 'worried',
  happy: 'happy',
  sad: 'sad'
}

const clamp = (n: number, lo: number, hi: number): number => (Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : 0)

export function reduceMascot(s: MascotInputs, a: MascotAction): MascotInputs {
  switch (a.type) {
    case 'setState': {
      const talking = a.state === 'talking'
      return {
        ...s,
        state: a.state,
        emotion: STATE_EMOTION[a.state] ?? s.emotion,
        isTalking: talking,
        visemeIndex: talking ? s.visemeIndex : 0
      }
    }
    case 'setEmotion':
      return { ...s, emotion: a.emotion }
    case 'setTalking':
      return {
        ...s,
        isTalking: a.value,
        state: a.value ? 'talking' : s.state === 'talking' ? 'idle' : s.state,
        visemeIndex: a.value ? s.visemeIndex : 0
      }
    case 'look':
      return { ...s, lookX: clamp(a.x, -1, 1), lookY: clamp(a.y, -1, 1) }
    case 'blink':
      return { ...s, blink: s.blink + 1 }
    case 'poke':
      return { ...s, poke: s.poke + 1 }
    case 'pat':
      return { ...s, pat: s.pat + 1, patLevel: a.level }
    case 'pose':
      if (s.pose === a.pose && s.facing === (a.facing ?? s.facing)) return s
      return { ...s, pose: a.pose, facing: a.facing ?? s.facing }
    case 'sizes': {
      const sizes = sanitizeSizes(a.sizes)
      const same = sizes.panel === s.sizes.panel && sizes.roam === s.sizes.roam && sizes.pet === s.sizes.pet
      return same ? s : { ...s, sizes }
    }
    case 'expression':
      return s.expression === a.expression ? s : { ...s, expression: a.expression }
    case 'viseme':
      return { ...s, visemeIndex: Math.round(clamp(a.index, 0, VISEME_COUNT - 1)) }
  }
}
