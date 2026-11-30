/** Central cooldown / priority for mascot reactions (phase 24). Pure: time is passed in. */

export const REACTION_LEVELS = ['calm', 'normal', 'lively'] as const
export type ReactionLevel = (typeof REACTION_LEVELS)[number]

/** Cooldown multiplier per level: calm reacts half as often, lively twice as often. */
export const LEVEL_FACTOR: Record<ReactionLevel, number> = { calm: 2, normal: 1, lively: 0.5 }

export type Priority = 'normal' | 'important'

export interface ReactionSpec {
  /** Minimum gap (ms, at "normal") before this same reaction may fire again. */
  cooldown: number
  priority: Priority
}

/** Minimum gap (ms, at "normal") between any two non-important reactions. */
export const GLOBAL_GAP = 2500
/** Even important events never fire faster than this. */
export const IMPORTANT_GAP = 800

export class ReactionGate {
  level: ReactionLevel = 'normal'
  private last = new Map<string, number>()
  private lastAny = -Infinity
  private lastImportant = -Infinity

  constructor(
    private specs: Record<string, ReactionSpec>,
    private now: () => number = Date.now
  ) {}

  /** May `name` fire now? Records it when yes. Unknown names are allowed (and never throttled). */
  allow(name: string): boolean {
    const spec = this.specs[name]
    if (!spec) return true
    const t = this.now()
    const f = LEVEL_FACTOR[this.level]
    if (t - (this.last.get(name) ?? -Infinity) < spec.cooldown * f) return false
    // Important reactions skip the queue: they only wait for each other, never for ordinary chatter.
    const important = spec.priority === 'important'
    if (important ? t - this.lastImportant < IMPORTANT_GAP : t - this.lastAny < GLOBAL_GAP * f) return false
    this.last.set(name, t)
    this.lastAny = t
    if (important) this.lastImportant = t
    return true
  }

  reset(): void {
    this.last.clear()
    this.lastAny = -Infinity
    this.lastImportant = -Infinity
  }
}
