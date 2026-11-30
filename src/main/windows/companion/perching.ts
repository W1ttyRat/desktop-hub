// Perching on window edges: riding a seat, hopping between windows and leaving a perch.
import { PerchRider, pickPerch, type Perch } from '@shared/perch'
import type { CompanionContext } from './context'

export class Perching {
  constructor(
    private c: CompanionContext,
    /** Fall from where the pet is now. */
    private fall: () => void
  ) {}

  ride(): void {
    const { c } = this
    if (!c.rider) return
    const r = c.rider.update(c.wins, c.pos.areas(), c.pos.opts(), Date.now())
    if (r.kind === 'fall') {
      c.rider = null
      if (r.reason === 'maximized') return this.zapAway()
      return this.drop()
    }
    const t = c.pos.fromSeat(r.seat)
    const cur = c.pos.winPos()
    const moved = !cur || Math.hypot(cur.x - t.x, cur.y - t.y) > 1.5
    if (moved) c.lastMoveAt = Date.now()
    const wasMoving = c.moving
    c.moving = Date.now() - c.lastMoveAt < 1500
    if (wasMoving !== c.moving) c.applyRates()
    if (c.mode === 'napping') return
    c.pos.glideTo(t)
  }

  start(p: Perch): void {
    const { c } = this
    c.rider = new PerchRider(p)
    c.mode = 'perched'
    c.lastMoveAt = Date.now()
    c.applyRates()
    c.applyPose()
    this.ride()
  }

  /** The pet's periodic stroll request. Returns true when handled here (perched somewhere). */
  onWalkRequest(): boolean {
    const { c } = this
    if (c.mode === 'mischief' || c.mode === 'napping' || c.mode === 'dragging' || c.mode === 'flying' || c.mode === 'landing') return true
    if (!c.canPerch()) return false
    const calm = c.d.calm()
    if (c.mode === 'perched') {
      const r = Math.random()
      if (r < 0.35) {
        const id = c.rider?.perch.id
        // another window if there is one, else a new spot along the same edge
        return this.hopToWindow(id) || this.hopToWindow(undefined, id) || true
      }
      if (r < 0.5) {
        this.drop()
        return true
      }
      return true // stays put
    }
    if (Math.random() < (calm ? 0.35 : 0.6)) return this.hopToWindow()
    return false
  }

  drop(): void {
    this.c.rider = null
    this.fall()
  }

  private hopToWindow(avoid?: number, only?: number): boolean {
    const { c } = this
    const home = c.d.homeAreas()
    const p = pickPerch(c.wins, home, c.pos.opts(), Math.random(), Math.random(), avoid, only)
    if (!p) return false
    const win = c.wins.find((w) => w.id === p.id)
    // A window spanning two monitors must not carry the pet off its preferred one.
    if (!win || !home.some((a) => win.x + p.offset >= a.x && win.x + p.offset <= a.x + a.width)) return false
    const target = c.pos.fromSeat({ x: win.x + p.offset, y: win.y })
    const prev = c.mode
    c.rider = null
    c.mode = 'free'
    c.pos.stopFollow()
    const ok = c.d.zapTo(target, () => {
      if (c.mode === 'free' && prev !== 'dragging') this.start(p)
    })
    if (!ok) {
      c.mode = prev
      return false
    }
    c.applyPose()
    return true
  }

  private zapAway(): void {
    const { c } = this
    // Maximized window: jump to the taskbar (bottom of the work area under the current spot).
    const cur = c.pos.winPos()
    const area = c.pos.areaAt(cur ? c.pos.feetOf(cur) : { x: 0, y: 0 })
    if (!cur || !area) return this.drop()
    const f = c.pos.feetOf(cur)
    c.mode = 'free'
    c.pos.stopFollow()
    const ok = c.d.zapTo(c.pos.fromFeet({ x: f.x, y: area.y + area.height }), () => c.applyPose())
    if (!ok) this.drop()
    c.applyRates()
    c.applyPose()
  }
}
