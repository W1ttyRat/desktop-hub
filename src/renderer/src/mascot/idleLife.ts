// Idle life: glancing around when bored, and falling asleep. Blinking is owned by Live2dMotion.
import type { MascotController } from './MascotController'
import { T, isNight } from './directorConfig'

export class IdleLife {
  /** When the pointer was last near the mascot; it does not wander right after. */
  lastPointerAt = -Infinity
  private sleepyFired = false
  private lastActivityAt: number
  private nextWanderAt = 0

  constructor(
    private c: MascotController,
    startedAt: number,
    private rand: () => number,
    private hour: () => number
  ) {
    this.lastActivityAt = startedAt
  }

  /** Something happened: restart the idle clock. */
  touch(t: number): void {
    this.lastActivityAt = t
    this.sleepyFired = false
  }

  sleeping(t: number): boolean {
    const after = isNight(this.hour()) ? T.sleepAfterNight : T.sleepAfter
    return t - this.lastActivityAt >= after
  }

  /** One clock step. `onSleepy` is called once each time it falls asleep. */
  run(t: number, followsPointer: boolean, onSleepy: () => void): void {
    if (this.sleeping(t)) {
      if (!this.sleepyFired) {
        this.sleepyFired = true
        onSleepy()
      }
      return
    }
    const bored = t - this.lastActivityAt >= T.bored
    const pointerQuiet = !followsPointer || t - this.lastPointerAt >= T.pointerQuiet
    if (bored && pointerQuiet && t >= this.nextWanderAt) {
      this.c.dispatch({ type: 'look', x: this.rand() * 1.6 - 0.8, y: this.rand() * 0.8 - 0.4 })
      this.nextWanderAt = t + 3000 + this.rand() * 3000
    }
  }
}
