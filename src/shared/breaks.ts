/** Break reminders (phase 26): the mascot suggests a break after long continuous activity. Pure: time is passed in. */

export const BREAK_MODES = ['off', 'normal', 'often'] as const
export type BreakMode = (typeof BREAK_MODES)[number]

const MIN = 60_000
/** Continuous activity (ms) before a reminder. */
export const BREAK_INTERVAL: Record<BreakMode, number> = { off: Infinity, normal: 60 * MIN, often: 30 * MIN }
/** A pause this long counts as a break already: the activity clock starts over. */
export const BREAK_RESET_GAP = 5 * MIN
export const SNOOZE_MS = 30 * MIN

export const isBreakMode = (v: unknown): v is BreakMode => (BREAK_MODES as readonly string[]).includes(v as string)

export class BreakTracker {
  mode: BreakMode = 'normal'
  private since: number | null = null
  private lastSeen = -Infinity
  private snoozedUntil = -Infinity

  constructor(private now: () => number = Date.now) {}

  /** The user (or a running session) is active right now. */
  activity(): void {
    const t = this.now()
    if (this.since === null || t - this.lastSeen >= BREAK_RESET_GAP) this.since = t
    this.lastSeen = t
  }

  /** How long the current stretch of activity has lasted (0 when idle). */
  activeFor(): number {
    const t = this.now()
    return this.since === null || t - this.lastSeen >= BREAK_RESET_GAP ? 0 : t - this.since
  }

  /**
   * Is a reminder due? `blocked` = something more important is going on (e.g. a permission prompt waits for the user).
   * Call `fired()` only if the reminder was actually shown, so a blocked one is retried on the next tick.
   */
  due(blocked: boolean): boolean {
    if (this.mode === 'off' || blocked) return false
    const t = this.now()
    if (t < this.snoozedUntil) return false
    return this.activeFor() >= BREAK_INTERVAL[this.mode]
  }

  /** Reminder shown: the next one comes after another full interval of activity. */
  fired(): void {
    this.since = this.now()
  }

  snooze(ms: number = SNOOZE_MS): void {
    this.snoozedUntil = this.now() + ms
  }

  get snoozed(): boolean {
    return this.now() < this.snoozedUntil
  }

  /** Debug / "remind me now": pretend the interval has passed. */
  force(): void {
    this.snoozedUntil = -Infinity
    const t = this.now()
    const interval = BREAK_INTERVAL[this.mode === 'off' ? 'normal' : this.mode]
    this.since = t - interval
    this.lastSeen = t
  }
}
