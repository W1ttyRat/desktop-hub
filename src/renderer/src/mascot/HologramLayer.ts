export interface HoloColors {
  primary: string
  secondary: string
  glow: string
}

interface Particle {
  x: number
  y: number
  vy: number
  size: number
  phase: number
}

/** Floating particles + scanlines + a faint projector base, drawn around the mascot. */
export class HologramLayer {
  private parts: Particle[] = []

  constructor(
    count = 28,
    private rand: () => number = Math.random
  ) {
    for (let i = 0; i < count; i++) this.parts.push(this.spawn(true))
  }

  private spawn(anywhere: boolean): Particle {
    return {
      x: this.rand(),
      y: anywhere ? this.rand() : 1.05,
      vy: 0.04 + this.rand() * 0.08,
      size: 0.6 + this.rand() * 1.8,
      phase: this.rand() * Math.PI * 2
    }
  }

  /** `energy` (0..1+) speeds particles up while Claude is busy. */
  update(dt: number, energy: number): void {
    for (let i = 0; i < this.parts.length; i++) {
      const p = this.parts[i]
      p.y -= p.vy * dt * (0.6 + energy)
      p.phase += dt * 2
      if (p.y < -0.05) this.parts[i] = this.spawn(false)
    }
  }

  drawBack(ctx: CanvasRenderingContext2D, w: number, h: number, c: HoloColors, t: number): void {
    // projector base: ellipse rings
    ctx.save()
    ctx.strokeStyle = c.secondary
    for (let i = 0; i < 3; i++) {
      ctx.globalAlpha = 0.35 - i * 0.1
      ctx.lineWidth = 1.2
      ctx.beginPath()
      ctx.ellipse(w / 2, h * 0.92, w * (0.22 + i * 0.07), h * (0.035 + i * 0.012), 0, 0, Math.PI * 2)
      ctx.stroke()
    }
    ctx.globalAlpha = 1
    for (const p of this.parts) {
      ctx.globalAlpha = 0.25 + 0.4 * (0.5 + 0.5 * Math.sin(p.phase))
      ctx.fillStyle = c.secondary
      ctx.fillRect(p.x * w + Math.sin(p.phase + t) * 3, p.y * h, p.size, p.size)
    }
    ctx.restore()
  }

  drawFront(ctx: CanvasRenderingContext2D, w: number, h: number, c: HoloColors, t: number): void {
    ctx.save()
    // scanlines
    ctx.globalAlpha = 0.09
    ctx.fillStyle = '#000'
    for (let y = 0; y < h; y += 3) ctx.fillRect(0, y, w, 1)
    // a bright sweep that rolls down the hologram
    const sweep = ((t * 0.25) % 1.4) - 0.2
    const g = ctx.createLinearGradient(0, sweep * h - 18, 0, sweep * h + 18)
    g.addColorStop(0, 'transparent')
    g.addColorStop(0.5, c.glow)
    g.addColorStop(1, 'transparent')
    ctx.globalAlpha = 0.22
    ctx.fillStyle = g
    ctx.fillRect(0, sweep * h - 18, w, 36)
    ctx.restore()
  }
}
