import type { Glitch } from './glitch'
import type { HoloColors } from './HologramLayer'

/** Offscreen buffers for the glitch pass; only used while a glitch is active. */
export class GlitchPainter {
  readonly layer: HTMLCanvasElement
  readonly layerCtx: CanvasRenderingContext2D
  private tint: HTMLCanvasElement
  private tintCtx: CanvasRenderingContext2D

  constructor(
    private size: number,
    private dpr: number
  ) {
    const make = (): [HTMLCanvasElement, CanvasRenderingContext2D] => {
      const cv = document.createElement('canvas')
      cv.width = size * dpr
      cv.height = size * dpr
      const cx = cv.getContext('2d')
      if (!cx) throw new Error('no 2d context')
      return [cv, cx]
    }
    ;[this.layer, this.layerCtx] = make()
    ;[this.tint, this.tintCtx] = make()
  }

  /** Clears the layer and sets its transform so callers draw in CSS pixels. */
  begin(): CanvasRenderingContext2D {
    const c = this.layerCtx
    c.setTransform(1, 0, 0, 1, 0, 0)
    c.clearRect(0, 0, this.layer.width, this.layer.height)
    c.setTransform(this.dpr, 0, 0, this.dpr, 0, 0)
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
  paint(ctx: CanvasRenderingContext2D, g: Glitch, colors: HoloColors): void {
    const s = this.size
    const off = g.level * s * 0.03
    ctx.save()
    ctx.globalAlpha = 0.7 * g.level
    ctx.drawImage(this.tinted(colors.primary), -off, 0, s, s)
    ctx.drawImage(this.tinted(colors.secondary), off, off * 0.3, s, s)
    ctx.globalAlpha = 1
    ctx.drawImage(this.layer, 0, 0, s, s)
    const d = this.dpr
    for (const sl of g.slices()) {
      const y = sl.y * s
      const h = sl.h * s
      ctx.clearRect(0, y, s, h)
      ctx.drawImage(this.layer, 0, y * d, s * d, h * d, sl.dx * s, y, s, h)
    }
    ctx.restore()
  }
}
