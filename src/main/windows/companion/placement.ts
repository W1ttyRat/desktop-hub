// Where the pet window is and how it moves: figure geometry, feet / seat conversions and the glide along an edge.
import { screen } from 'electron'
import type { Area } from '@shared/perch'
import { petGeo } from '@shared/sprites'
import type { CompanionDeps } from './context'

export type Pt = { x: number; y: number }

const FOLLOW_MS = 30

export class Placement {
  private target: Pt | null = null
  private follow: ReturnType<typeof setInterval> | null = null

  /** `gliding` turns false once the glide must stop (the pet left its perch). */
  constructor(
    private d: CompanionDeps,
    private gliding: () => boolean
  ) {}

  areas(): Area[] {
    return screen.getAllDisplays().map((d) => d.workArea)
  }

  areaAt(p: Pt): Area | null {
    const as = this.areas()
    return as.find((a) => p.x >= a.x && p.x <= a.x + a.width) ?? as[0] ?? null
  }

  figureH(): number {
    return this.d.size()
  }

  geo(facing: 1 | -1 = 1): ReturnType<typeof petGeo> {
    return petGeo(this.d.size(), this.figureH(), facing)
  }

  opts(): { figureH: number } {
    return { figureH: this.figureH() }
  }

  private facing(): 1 | -1 {
    return 1
  }

  winPos(): Pt | null {
    const w = this.d.win()
    if (!w || w.isDestroyed()) return null
    const [x, y] = w.getPosition()
    return { x, y }
  }

  place(p: Pt): void {
    const w = this.d.win()
    if (w && !w.isDestroyed()) w.setBounds({ x: Math.round(p.x), y: Math.round(p.y), width: this.d.size(), height: this.d.size() })
  }

  feetOf(p: Pt): Pt {
    const g = this.geo(this.facing())
    return { x: p.x + g.feet.x, y: p.y + g.feet.y }
  }

  fromFeet(f: Pt): Pt {
    const g = this.geo(this.facing())
    return { x: f.x - g.feet.x, y: f.y - g.feet.y }
  }

  fromSeat(s: Pt): Pt {
    const g = this.geo(this.facing())
    return { x: s.x - g.seat.x, y: s.y - g.seat.y }
  }

  stopFollow(): void {
    if (this.follow) clearInterval(this.follow)
    this.follow = null
  }

  /** Glide the window to `target` (the seat moves at ~4-10 Hz, the pet should not jerk). */
  glideTo(target: Pt): void {
    this.target = target
    if (this.follow) return
    this.follow = setInterval(() => {
      const cur = this.winPos()
      if (!cur || !this.target || !this.gliding()) return this.stopFollow()
      const dx = this.target.x - cur.x
      const dy = this.target.y - cur.y
      if (Math.abs(dx) < 0.6 && Math.abs(dy) < 0.6) {
        this.place(this.target)
        return this.stopFollow()
      }
      this.place({ x: cur.x + dx * 0.4, y: cur.y + dy * 0.4 })
    }, FOLLOW_MS)
  }
}
