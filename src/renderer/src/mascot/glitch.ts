export interface GlitchSlice {
  /** Top of the band and its height, as fractions of the canvas height. */
  y: number
  h: number
  /** Horizontal shift as a fraction of the canvas width. */
  dx: number
}

/**
 * Glitch timing: `trigger` spikes the level, it decays in ~0.25 s, and idle bursts fire every 6-14 s.
 * Pure (inject `rand`) so it is unit-tested; the renderer only does extra work while `active`.
 */
export class Glitch {
  level = 0
  private untilIdle: number

  constructor(private rand: () => number = Math.random) {
    this.untilIdle = this.nextIdle()
  }

  private nextIdle(): number {
    return 6 + this.rand() * 8
  }

  trigger(strength = 1): void {
    this.level = Math.max(this.level, Math.min(1, strength))
  }

  /** `idle` = random bursts allowed (off while sleeping). */
  update(dt: number, idle: boolean): void {
    this.level = Math.max(0, this.level - dt * 4)
    if (!idle) return
    this.untilIdle -= dt
    if (this.untilIdle <= 0) {
      this.trigger(0.6)
      this.untilIdle = this.nextIdle()
    }
  }

  get active(): boolean {
    return this.level > 0.02
  }

  /** 2-4 shifted bands, wider shifts at higher levels. */
  slices(): GlitchSlice[] {
    const n = 2 + Math.floor(this.rand() * 3)
    const out: GlitchSlice[] = []
    for (let i = 0; i < n; i++) {
      out.push({ y: this.rand() * 0.9, h: 0.02 + this.rand() * 0.08, dx: (this.rand() - 0.5) * 0.12 * this.level })
    }
    return out
  }
}
