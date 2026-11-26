import type { Glitch } from './glitch'
import type { MascotColors } from './zapPaint'

/** Offscreen buffers for the glitch pass; only used while a glitch is active. */
export class GlitchPainter {
  readonly layer: HTMLCanvasElement
  readonly layerCtx: CanvasRenderingContext2D
  private tint: HTMLCanvasElement
  private tintCtx: CanvasRenderingContext2D

  constructor(
    private width: number,
    /** Extra canvas on each side of `width`. */
    private bleed: number,
    private height: number,
    private dpr: number
  ) {
    const make = (): [HTMLCanvasElement, CanvasRenderingContext2D] => {
      const cv = document.createElement('canvas')
      cv.width = Math.round((width + 2 * bleed) * dpr)
      cv.height = height * dpr
      const cx = cv.getContext('2d')
      if (!cx) throw new Error('no 2d context')
      return [cv, cx]
    }
    ;[this.layer, this.layerCtx] = make()
    ;[this.tint, this.tintCtx] = make()
  }

  /** Clears the layer and sets its transform so callers draw in CSS pixels, x = 0 at the figure box. */
  begin(): CanvasRenderingContext2D {
    const c = this.layerCtx
    c.setTransform(1, 0, 0, 1, 0, 0)
    c.clearRect(0, 0, this.layer.width, this.layer.height)
    c.setTransform(this.dpr, 0, 0, this.dpr, this.bleed * this.dpr, 0)
    return c
  }

  private tinted(color: string): HTMLCanvasElement {
    const c = this.tintCtx
    c.globalCompositeOperation = 'copy'
    c.drawImage(this.layer, 0, 0)
    c.globalCompositeOperation = 'source-in'
    c.fillStyle = color
    c.fillRect(0, 0, this.tint.width, this.tint.height)
    c.globalCompositeOperation = 'source-over'
    return this.tint
  }

  /** Composites the layer onto `ctx` (already scaled by dpr): colour-split ghosts, then sliced bands. */
  paint(ctx: CanvasRenderingContext2D, g: Glitch, colors: MascotColors): void {
    const w = this.width
    const s = this.height
    const off = g.level * w * 0.03
    const x = -this.bleed
    const full = w + 2 * this.bleed
    ctx.save()
    ctx.globalAlpha = 0.7 * g.level
    ctx.drawImage(this.tinted(colors.primary), x - off, 0, full, s)
    ctx.drawImage(this.tinted(colors.secondary), x + off, off * 0.3, full, s)
    ctx.globalAlpha = 1
    ctx.drawImage(this.layer, x, 0, full, s)
    const d = this.dpr
    for (const sl of g.slices()) {
      const y = sl.y * s
      const h = sl.h * s
      ctx.clearRect(x, y, full, h)
      ctx.drawImage(this.layer, 0, y * d, full * d, h * d, x + sl.dx * w, y, full, h)
    }
    ctx.restore()
  }
}
