// Dev and test helper: records the model parameters of each frame and reports the largest jump per parameter.
export class ParamRecorder {
  private prev: Record<string, number> | null = null
  readonly maxJump: Record<string, number> = {}
  frames = 0

  record(params: Record<string, number>): void {
    if (this.prev) {
      for (const [k, v] of Object.entries(params)) {
        const d = Math.abs(v - (this.prev[k] ?? v))
        if (d > (this.maxJump[k] ?? 0)) this.maxJump[k] = d
      }
    }
    this.prev = { ...params }
    this.frames++
  }

  /** The parameter with the biggest jump, ignoring the listed ones (blink snaps by design). */
  worst(ignore: readonly string[] = []): { name: string; jump: number } {
    let best = { name: '', jump: 0 }
    for (const [name, jump] of Object.entries(this.maxJump)) if (!ignore.includes(name) && jump > best.jump) best = { name, jump }
    return best
  }
}
