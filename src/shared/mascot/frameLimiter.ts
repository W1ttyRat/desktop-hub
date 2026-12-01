// Frame-rate cap for requestAnimationFrame loops. Keeps leftover time so the average matches the cap at any refresh rate.
const SLACK_MS = 0.5

export class FrameLimiter {
  private acc = 0
  private prev: number | null = null

  /** `fps` of 0 means no cap. */
  constructor(private fps: number) {}

  setFps(fps: number): void {
    this.fps = fps
  }

  /** Call on every animation frame with its timestamp (ms); true when a frame should be drawn now. */
  shouldRun(now: number): boolean {
    if (this.fps <= 0) return true
    const step = 1000 / this.fps
    if (this.prev === null) {
      this.prev = now
      return true
    }
    this.acc += now - this.prev
    this.prev = now
    if (this.acc < step - SLACK_MS) return false
    // A long gap (hidden window, stall) is dropped instead of being played back as a burst.
    this.acc = this.acc >= step * 2 ? 0 : Math.max(0, this.acc - step)
    return true
  }

  /** Forget the leftover and the last timestamp, e.g. after the window comes back. */
  reset(): void {
    this.acc = 0
    this.prev = null
  }
}
