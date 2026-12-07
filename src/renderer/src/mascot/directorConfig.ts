// Timings, reaction cooldowns and other constants of the mascot director.
import type { Expression } from '@shared/mascot/expression'
import type { MascotState } from '@shared/mascot/mascot'
import type { PersonaEvent } from '@shared/mascot/persona'
import type { ReactionSpec } from '@shared/mascot/reactions'

/** Timings in ms. */
export const T = {
  talkingGrace: 1500,
  happyHold: 3000,
  sadHold: 4000,
  pettingHold: 2000,
  pokeHold: 1200,
  /** This many pokes, each within `annoyedWithin` of the one before, annoy it. */
  annoyedPokes: 3,
  annoyedWithin: 3000,
  notifyHold: 2500,
  greetHold: 3000,
  bored: 20_000,
  sleepAfter: 60_000,
  sleepAfterNight: 30_000,
  pointerQuiet: 5000,
  /** Petting = this many horizontal direction changes within the window. */
  pettingTurns: 4,
  pettingWindow: 1500,
  /** Phase 73: the mood after a mini-game ends. */
  gameHold: 4000,
  /** Phase 72: extra happy time per bond level after a head pat. */
  patBonus: 400,
  togetherStep: 60_000
}

/** Cooldown/priority per persona reaction (phase 24). Cooldowns are for the "normal" level. */
export const SPECS: Record<PersonaEvent, ReactionSpec> = {
  permission: { cooldown: 0, priority: 'important' },
  error: { cooldown: 0, priority: 'important' },
  done: { cooldown: 0, priority: 'important' },
  offline: { cooldown: 0, priority: 'important' },
  online: { cooldown: 0, priority: 'normal' },
  notification: { cooldown: 4000, priority: 'normal' },
  morning: { cooldown: 0, priority: 'normal' },
  poke: { cooldown: 0, priority: 'normal' },
  petted: { cooldown: 6000, priority: 'normal' },
  sleepy: { cooldown: 0, priority: 'normal' },
  multitask: { cooldown: 10_000, priority: 'normal' },
  hover: { cooldown: 25_000, priority: 'normal' },
  wake: { cooldown: 15_000, priority: 'normal' },
  praise: { cooldown: 3000, priority: 'important' },
  break: { cooldown: 0, priority: 'normal' },
  breakover: { cooldown: 0, priority: 'important' },
  todo: { cooldown: 20_000, priority: 'normal' },
  dirty: { cooldown: 120_000, priority: 'normal' },
  remark: { cooldown: 60_000, priority: 'normal' },
  stat: { cooldown: 600_000, priority: 'normal' },
  goodmove: { cooldown: 8000, priority: 'normal' },
  gamewon: { cooldown: 0, priority: 'important' },
  gamelost: { cooldown: 0, priority: 'important' },
  gamedraw: { cooldown: 0, priority: 'important' }
}

/** Phase 73: what happened in a mini-game, from the user's side. */
export type GameEvent = 'move' | 'good' | 'won' | 'lost' | 'draw'

/** The mascot is the opponent: pleased when it wins, down when it loses. */
export const GAME_END: Record<'won' | 'lost' | 'draw', { state: MascotState; line: PersonaEvent }> = {
  won: { state: 'sad', line: 'gamewon' },
  lost: { state: 'happy', line: 'gamelost' },
  draw: { state: 'thinking', line: 'gamedraw' }
}

/** Gaze distance (in reach units) below which the cursor counts as "close", and above which it is "away" again. */
export const HOVER_NEAR = 0.45
export const HOVER_FAR = 1.2

/** A state that wins over lower layers until its time is up. */
export interface Hold {
  state: MascotState
  until: number
  expression?: Expression
}

export const isNight = (hour: number): boolean => hour >= 23 || hour < 6
