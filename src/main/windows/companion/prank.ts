// Mischief (phase 72): when a prank may start, and putting the pet back afterwards.
import { app, powerMonitor } from 'electron'
import { mayMischief, mischiefGap } from '@shared/pet/mischief'
import type { PerchRider } from '@shared/pet/perch'
import { playPrank } from '../mischief'
import type { CompanionContext } from './context'

const PRANK_LIMIT_MS = 20_000

export class Prank {
  private nextAt = 0

  constructor(
    private c: CompanionContext,
    private perching: { ride(): void; drop(): void }
  ) {}

  /** Put the next prank one gap from now. */
  schedule(): void {
    this.nextAt = Date.now() + this.gap()
  }

  check(): void {
    const { c } = this
    if (Date.now() < this.nextAt || !this.may(c.mode === 'free' || c.mode === 'perched')) return
    const win = c.d.win()
    const from = c.pos.winPos()
    if (!win || !from) return
    const before = c.mode
    const perch = c.rider
    c.pos.stopFollow()
    c.mode = 'mischief'
    c.rider = null
    const started = playPrank({
      host: c.host,
      size: c.d.size(),
      from,
      wins: c.wins,
      petHandle: Number(win.getNativeWindowHandle().readBigUInt64LE(0)),
      zapTo: (pos, done) => c.d.zapTo(pos, () => (c.mode === 'mischief' ? done() : undefined)),
      place: (p) => c.pos.place(p),
      setOnTop: (on) => c.d.setOnTop(on),
      face: (dir) => c.d.setPose(null, dir),
      still: () => c.mode === 'mischief' && this.may(true),
      later: (fn, ms) => c.timers.push(setTimeout(() => (c.mode === 'mischief' ? fn() : undefined), ms)),
      done: () => this.end(perch)
    })
    if (!started) {
      c.mode = before
      c.rider = perch
      return
    }
    this.schedule()
    // A jump cut short (the pet options or size changed) never calls back, so no prank may last for ever.
    c.timers.push(
      setTimeout(() => {
        if (c.mode !== 'mischief') return
        c.d.setOnTop(true)
        c.mode = 'free'
        c.applyRates()
        c.applyPose()
      }, PRANK_LIMIT_MS)
    )
    c.applyPose()
  }

  private gap(): number {
    // Dev only: a short fixed gap, so mischief can be checked without waiting minutes.
    const test = app.isPackaged ? 0 : Number(process.env.HUB_MISCHIEF_S) * 1000
    return test > 0 ? test : mischiefGap(Math.random())
  }

  private may(atRest: boolean): boolean {
    const { c } = this
    return mayMischief({
      enabled: c.cfg.mischief,
      calm: c.d.calm(),
      atRest,
      free: c.shown && c.d.visible() && c.d.allowPerch(),
      fullscreen: c.fullscreen,
      watching: c.playing() === 'video',
      idleS: powerMonitor.getSystemIdleTime()
    })
  }

  /** Back to how the pet was. Perching may have been ruled out meanwhile: then it drops, or stays put when locked. */
  private end(perch: PerchRider | null): void {
    const { c } = this
    c.clearTimers()
    const back = c.canPerch() ? perch : null
    c.mode = back ? 'perched' : 'free'
    c.rider = back
    c.applyPose()
    if (back) this.perching.ride()
    else if (perch && !c.d.locked()) this.perching.drop()
    c.applyRates()
  }
}
