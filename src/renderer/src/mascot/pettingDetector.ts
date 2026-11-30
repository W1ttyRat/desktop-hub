// Recognises petting: quick back-and-forth pointer movement over the mascot.
import { T } from './directorConfig'

export class PettingDetector {
  private turns: number[] = []
  private lastDx = 0
  private lastX: number | null = null

  /** The pointer left the mascot. */
  leave(): void {
    this.lastX = null
  }

  /** A pointer position over the mascot; true when this one completes a pet. */
  move(x: number, t: number): boolean {
    if (this.lastX !== null) {
      const dx = x - this.lastX
      if (Math.abs(dx) > 0.02) {
        if (this.lastDx !== 0 && Math.sign(dx) !== Math.sign(this.lastDx)) this.turns.push(t)
        this.lastDx = dx
      }
    }
    this.lastX = x
    this.turns = this.turns.filter((ts) => t - ts <= T.pettingWindow)
    if (this.turns.length < T.pettingTurns) return false
    this.turns = []
    return true
  }
}
