// Drag, toss and landing: the pet flies with the release velocity until it hits an edge or the taskbar.
import { screen } from 'electron'
import { canPerchOn, freeSpans, type Perch } from '@shared/pet/perch'
import { releaseVelocity, startBody, stepToss, type Body, type Sample, type Surface } from '@shared/pet/toss'
import { specOf } from '@shared/mascot/sprites'
import { settings } from '../../store/settings'
import type { CompanionContext } from './context'
import type { Pt } from './placement'

const FLY_MS = 16
const LAND_MS = (specOf('land').frames / specOf('land').fps) * 1000 + 60

export class Flight {
  private fly: ReturnType<typeof setInterval> | null = null
  private samples: Sample[] = []
  private body: Body | null = null
  private lastFly = 0

  constructor(
    private c: CompanionContext,
    private perch: (p: Perch) => void
  ) {}

  stop(): void {
    if (this.fly) clearInterval(this.fly)
    this.fly = null
    this.body = null
  }

  dragStart(): void {
    const { c } = this
    c.stopAll()
    if (c.mode === 'mischief') c.d.setOnTop(true)
    c.rider = null
    c.mode = 'dragging'
    this.samples = []
    c.moving = false
    c.applyRates()
    c.applyPose()
  }

  dragMove(): void {
    if (this.c.mode !== 'dragging') return
    const at = screen.getCursorScreenPoint()
    this.samples.push({ x: at.x, y: at.y, t: Date.now() })
    if (this.samples.length > 12) this.samples.shift()
  }

  /** Release: the pet flies with the measured velocity. */
  dragEnd(): void {
    if (this.c.mode !== 'dragging') return
    const cur = this.c.pos.winPos()
    if (!cur) return
    this.start(this.c.pos.feetOf(cur), releaseVelocity(this.samples))
  }

  /** End a drag without a throw: the pet stays where it is. */
  dragCancel(): void {
    const { c } = this
    if (c.mode !== 'dragging') return
    c.mode = 'free'
    c.applyRates()
    c.applyPose()
  }

  /** Fall straight down from where the pet is. */
  fall(): void {
    const cur = this.c.pos.winPos()
    if (!cur) return
    this.start(this.c.pos.feetOf(cur), { vx: 0, vy: 0 })
  }

  private surfaces(): Surface[] {
    const { c } = this
    const out: Surface[] = c.pos.areas().map((a) => ({ y: a.y + a.height, x0: a.x, x1: a.x + a.width }))
    if (c.canPerch()) {
      for (const w of c.wins) {
        if (!canPerchOn(w, c.pos.areas(), c.pos.opts())) continue
        for (const [s, e] of freeSpans(w, c.wins)) out.push({ winId: w.id, y: w.y, x0: s, x1: e })
      }
    }
    return out
  }

  private start(feet: Pt, v: { vx: number; vy: number }): void {
    const { c } = this
    c.stopAll()
    c.mode = 'flying'
    const calm = c.d.calm()
    this.body = startBody(feet, v, calm)
    this.lastFly = Date.now()
    const as = c.pos.areas()
    const bounds = {
      x0: Math.min(...as.map((a) => a.x)),
      x1: Math.max(...as.map((a) => a.x + a.width)),
      top: Math.min(...as.map((a) => a.y)) + c.pos.figureH() * 0.9
    }
    const surfaces = this.surfaces()
    c.applyRates()
    c.applyPose()
    this.fly = setInterval(() => {
      if (!this.body) return this.stop()
      const now = Date.now()
      const dt = Math.min(0.05, (now - this.lastFly) / 1000)
      this.lastFly = now
      const r = stepToss(this.body, dt, { bounds, surfaces, calm })
      this.body = r.body
      c.pos.place(c.pos.fromFeet({ x: r.body.x, y: r.body.y }))
      if (r.landed) {
        const s = r.landed
        this.stop()
        this.land(s)
      }
    }, FLY_MS)
  }

  private land(s: Surface): void {
    const { c } = this
    c.mode = 'landing'
    c.applyPose()
    c.timers.push(
      setTimeout(() => {
        if (c.mode !== 'landing') return
        const w = c.pos.winPos()
        if (w) settings().set('petPosition', { x: Math.round(w.x), y: Math.round(w.y), size: c.d.size() })
        const win = s.winId !== undefined ? c.wins.find((x) => x.id === s.winId) : undefined
        if (win && c.canPerch()) {
          const f = c.pos.winPos() ? c.pos.feetOf(c.pos.winPos() as Pt) : null
          if (f) return this.perch({ id: win.id, offset: Math.round(f.x - win.x) })
        }
        c.mode = 'free'
        c.applyRates()
        c.applyPose()
      }, LAND_MS)
    )
  }
}
