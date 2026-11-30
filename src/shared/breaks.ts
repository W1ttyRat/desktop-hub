/**
 * Break reminders and the break countdown (phases 26 and 62): the mascot suggests a break after long continuous activity,
 * the user starts it, and a countdown runs. Pure: time is passed in.
 */

export interface BreakSettings {
  /** Remind at all. */
  enabled: boolean
  /** Continuous work before a reminder. */
  workMinutes: number
  /** Length of the break countdown. */
  breakMinutes: number
}

export const DEFAULT_BREAK_SETTINGS: BreakSettings = { enabled: true, workMinutes: 60, breakMinutes: 5 }
export const WORK_MINUTES_RANGE = { min: 1, max: 240 } as const
export const BREAK_MINUTES_RANGE = { min: 1, max: 60 } as const

const MIN = 60_000
/** A pause this long counts as a break already: the activity clock starts over. */
export const BREAK_RESET_GAP = 5 * MIN
export const SNOOZE_MS = 30 * MIN

const minutes = (v: unknown, range: { min: number; max: number }, fallback: number): number =>
  typeof v === 'number' && Number.isFinite(v) ? Math.min(range.max, Math.max(range.min, Math.round(v))) : fallback

export function sanitizeBreakSettings(raw: unknown): BreakSettings {
  const r = (typeof raw === 'object' && raw !== null ? raw : {}) as Partial<BreakSettings>
  const d = DEFAULT_BREAK_SETTINGS
  return {
    enabled: typeof r.enabled === 'boolean' ? r.enabled : d.enabled,
    workMinutes: minutes(r.workMinutes, WORK_MINUTES_RANGE, d.workMinutes),
    breakMinutes: minutes(r.breakMinutes, BREAK_MINUTES_RANGE, d.breakMinutes)
  }
}

/** The saved settings; `legacy` is the pre-phase-62 value ('off' | 'normal' = 60 min | 'often' = 30 min). */
export function readBreakSettings(saved: string | null, legacy: string | null): BreakSettings {
  if (saved !== null) {
    try {
      return sanitizeBreakSettings(JSON.parse(saved))
    } catch {
      return { ...DEFAULT_BREAK_SETTINGS }
    }
  }
  if (legacy === 'off') return { ...DEFAULT_BREAK_SETTINGS, enabled: false }
  if (legacy === 'often') return { ...DEFAULT_BREAK_SETTINGS, workMinutes: 30 }
  return { ...DEFAULT_BREAK_SETTINGS }
}

/** Where the break flow is. `offer` waits for the user: the countdown never starts by itself. */
export type BreakState = { phase: 'none' } | { phase: 'offer' } | { phase: 'running'; endsAt: number } | { phase: 'over' }
export const NO_BREAK: BreakState = { phase: 'none' }

/** `play` opens the mini-games (phase 73); the countdown goes on. */
export const BREAK_ACTIONS = ['start', 'snooze', 'cancel', 'dismiss', 'play'] as const
export type BreakAction = (typeof BREAK_ACTIONS)[number]

export const isBreakAction = (v: unknown): v is BreakAction => (BREAK_ACTIONS as readonly string[]).includes(v as string)

export function isBreakState(v: unknown): v is BreakState {
  const s = v as { phase?: unknown; endsAt?: unknown } | null | undefined
  if (s?.phase === 'running') return typeof s.endsAt === 'number' && Number.isFinite(s.endsAt)
  return s?.phase === 'none' || s?.phase === 'offer' || s?.phase === 'over'
}

/** Time left as m:ss, rounded up so it reads 0:00 only once the break is over. */
export function formatCountdown(ms: number): string {
  const s = Math.max(0, Math.ceil(ms / 1000))
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
}

export class BreakTracker {
  enabled = DEFAULT_BREAK_SETTINGS.enabled
  workMs = DEFAULT_BREAK_SETTINGS.workMinutes * MIN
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
    if (!this.enabled || blocked) return false
    if (this.now() < this.snoozedUntil) return false
    return this.activeFor() >= this.workMs
  }

  /** Reminder shown: the next one comes after another full stretch of activity. */
  fired(): void {
    this.since = this.now()
  }

  /** Hold back a reminder that has not been shown yet. */
  snooze(ms: number = SNOOZE_MS): void {
    this.snoozedUntil = this.now() + ms
  }

  /** "Snooze" on a shown reminder: it comes back after `ms` more activity, whatever the work time is. */
  postpone(ms: number = SNOOZE_MS): void {
    this.snooze(ms)
    const t = this.now()
    this.since = t - this.workMs + ms
    this.lastSeen = t
  }

  get snoozed(): boolean {
    return this.now() < this.snoozedUntil
  }

  /** A break was just taken: the activity clock starts over with the next activity. */
  reset(): void {
    this.since = null
    this.snoozedUntil = -Infinity
  }
}
