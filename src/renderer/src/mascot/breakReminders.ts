// Break reminders: settings, the offer / countdown / over state and the buttons on the break card.
import { BreakTracker, NO_BREAK, sanitizeBreakSettings, type BreakAction, type BreakSettings, type BreakState } from '@shared/pet/breaks'

export interface BreakHost {
  now(): number
  /** Wake the mascot up. */
  touch(): void
  /** Ask the central reaction gate whether a due reminder may be shown now. */
  allow(): boolean
  announceOffer(): void
  announceOver(): void
}

export class BreakReminders {
  /** Phase 73: "Play" on the break countdown; set by the app, which opens the Games page. */
  onPlay: (() => void) | null = null
  private tracker: BreakTracker
  private settingsValue: BreakSettings = sanitizeBreakSettings(null)
  private stateValue: BreakState = NO_BREAK
  private listeners = new Set<() => void>()

  constructor(private host: BreakHost) {
    this.tracker = new BreakTracker(() => host.now())
  }

  /** The user did something (or Claude is working): time at the PC. */
  activity(): void {
    this.tracker.activity()
  }

  configure(s: BreakSettings): void {
    this.settingsValue = sanitizeBreakSettings(s)
    this.tracker.enabled = this.settingsValue.enabled
    this.tracker.workMs = this.settingsValue.workMinutes * 60_000
    if (!this.tracker.enabled && this.state.phase === 'offer') this.setState(NO_BREAK)
  }

  get settings(): BreakSettings {
    return this.settingsValue
  }

  /** Offer / countdown / over. The same object until it changes (for useSyncExternalStore). */
  get state(): BreakState {
    return this.stateValue
  }

  readonly getState = (): BreakState => this.stateValue

  readonly subscribe = (l: () => void): (() => void) => {
    this.listeners.add(l)
    return () => this.listeners.delete(l)
  }

  private setState(s: BreakState): void {
    this.stateValue = s
    for (const l of this.listeners) l()
  }

  /** A button on the break card (HUD or desktop pet). One that does not fit the current phase is ignored. */
  action(a: BreakAction): void {
    const phase = this.state.phase
    if (a === 'start' && phase === 'offer') {
      this.setState({ phase: 'running', endsAt: this.host.now() + this.settings.breakMinutes * 60_000 })
    } else if (a === 'snooze' && phase === 'offer') {
      this.tracker.postpone()
      this.setState(NO_BREAK)
    } else if (a === 'cancel' && phase === 'running') {
      this.tracker.fired() // the next reminder comes after another full stretch of work
      this.setState(NO_BREAK)
    } else if (a === 'play' && phase === 'running') {
      this.onPlay?.()
    } else if (a === 'dismiss' && phase === 'over') {
      this.setState(NO_BREAK)
    }
  }

  /** Hold reminders back for a while ("snooze"). */
  snooze(): void {
    if (this.state.phase === 'offer') this.action('snooze')
    else this.tracker.snooze()
  }

  get snoozed(): boolean {
    return this.tracker.snoozed
  }

  /** "Remind me now": the same offer a due reminder makes, even when reminders are off or snoozed. */
  trigger(): void {
    if (this.state.phase !== 'running') this.offer()
  }

  /** Clock step: ends a running countdown or offers a due break. */
  check(permissionPending: boolean): void {
    const s = this.state
    if (s.phase === 'running') {
      if (this.host.now() >= s.endsAt) this.finish()
      return
    }
    if (s.phase === 'offer' || !this.tracker.due(permissionPending)) return
    // Goes through the gate like every bubble; if it is refused the reminder stays due and is retried next tick.
    if (this.host.allow()) this.offer()
  }

  private offer(): void {
    this.tracker.fired()
    this.setState({ phase: 'offer' })
    this.host.announceOffer()
  }

  private finish(): void {
    this.host.touch() // wakes the mascot up for the announcement
    this.tracker.reset()
    this.setState({ phase: 'over' })
    this.host.announceOver()
  }
}
