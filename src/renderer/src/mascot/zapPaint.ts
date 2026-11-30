import type { ZapView } from '@shared/mascot/zap'

/** Theme colours the glitch and zap effects paint with. */
export interface MascotColors {
  primary: string
  secondary: string
  glow: string
}

/** Where a zap source plugs into the canvas: the roam layer's runner, the pet window's one-shot effect. */
export interface ZapSource {
  view(): ZapView | null
  /** Reduced motion: softer flashes, no static noise. */
  readonly calm?: boolean
}

const ease = (k: number): number => k * k * (3 - 2 * k)

export interface ZapLook {
  /** Horizontal / vertical squash around the feet (wind-up shrinks to a line). */
  sx: number
  sy: number
  alpha: number
  /** Glitch level to force this frame (RGB split + sliced bands). */
  glitch: number
  /** In the reveal: the top fraction of the body that is visible, else 1. */
  reveal: number
}

/** How the body looks for a zap beat. The gap draws no body (`alpha` 0). */
export function zapLook(v: ZapView, calm: boolean): ZapLook {
  const soft = calm ? 0.5 : 1
  switch (v.phase) {
    case 'out': {
      const k = ease(v.k)
      return { sx: 1 - 0.96 * k * k, sy: 1 + 0.06 * k, alpha: 1 - 0.4 * k * k * k, glitch: (0.25 + 0.75 * v.k) * soft, reveal: 1 }
    }
    case 'gap':
      return { sx: 0, sy: 1, alpha: 0, glitch: 0, reveal: 0 }
    case 'in':
      return { sx: 1, sy: 1, alpha: 1, glitch: (1 - v.k) * 0.9 * soft, reveal: ease(Math.min(1, v.k * 1.15)) }
  }
}

/** Short static in the gap: a few bright scanlines and a vertical line where the body is about to appear. */
export function paintGap(ctx: CanvasRenderingContext2D, w: number, h: number, feetY: number, colors: MascotColors, calm: boolean): void {
  if (calm) return
  ctx.save()
  const cx = w / 2
  for (let i = 0; i < 7; i++) {
    const y = h * (0.1 + Math.random() * 0.8)
    const len = w * (0.08 + Math.random() * 0.22)
    ctx.globalAlpha = 0.25 + Math.random() * 0.4
    ctx.fillStyle = Math.random() < 0.5 ? colors.primary : colors.secondary
    ctx.fillRect(cx - len / 2 + (Math.random() - 0.5) * w * 0.1, y, len, 1 + Math.random() * 1.5)
  }
  ctx.globalAlpha = 0.5
  ctx.fillStyle = colors.secondary
  ctx.fillRect(cx - 1, feetY - h * 0.5, 2, h * 0.5)
  ctx.restore()
}

/** Bright edge of the scanline reveal and the shock ring on the floor. */
export function paintReveal(ctx: CanvasMascot2D, w: number, h: number, feetY: number, colors: MascotColors, v: ZapView, look: ZapLook, calm: boolean): void {
  ctx.save()
  const y = h * look.reveal
  if (look.reveal < 1) {
    ctx.globalAlpha = calm ? 0.5 : 0.9
    ctx.fillStyle = colors.secondary
    ctx.fillRect(w * 0.15, y, w * 0.7, 2)
  }
  const k = v.k
  ctx.globalAlpha = (1 - k) * (calm ? 0.4 : 0.8)
  ctx.strokeStyle = colors.primary
  ctx.lineWidth = 2
  ctx.beginPath()
  ctx.ellipse(w / 2, feetY, w * (0.08 + 0.4 * k), h * (0.012 + 0.03 * k), 0, 0, Math.PI * 2)
  ctx.stroke()
  ctx.restore()
}

type CanvasMascot2D = CanvasRenderingContext2D
