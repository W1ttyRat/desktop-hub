// Napping: lie down after a quiet spell and wake on input.
import { powerMonitor } from 'electron'
import { shouldNap } from '@shared/pet/desktop'
import { sanitizeNotify } from '@shared/notifications/tasks'
import { specOf } from '@shared/mascot/sprites'
import type { Pose } from '@shared/mascot/pose'
import { settings } from '../../store/settings'
import type { CompanionContext } from './context'

const LAYDOWN_MS = (specOf('laydown').frames / specOf('laydown').fps) * 1000

export class Nap {
  private since = 0

  constructor(
    private c: CompanionContext,
    /** Follow the perch again after waking up on it. */
    private ride: () => void
  ) {}

  pose(): Pose {
    return Date.now() - this.since >= LAYDOWN_MS ? 'laydown_sleep' : 'laydown'
  }

  check(): void {
    const { c } = this
    if (!c.shown || !c.d.visible()) return
    if (c.mode !== 'napping' && c.playing() === 'video') return // watching: no input is expected
    const idle = powerMonitor.getSystemIdleTime()
    if (c.mode === 'napping') {
      if (idle < 2 && Date.now() - this.since > 2500) this.wake()
      else if (c.mode === 'napping') c.applyPose() // laydown → laydown_sleep once the clip is over
      return
    }
    if (c.mode !== 'free' && c.mode !== 'perched') return
    const now = new Date()
    const quiet = sanitizeNotify(settings().get('notify')).quiet
    if (!shouldNap(c.cfg, idle, now.getHours() * 60 + now.getMinutes(), quiet)) return
    this.lieDown()
  }

  wake(): void {
    const { c } = this
    if (c.mode !== 'napping') return
    const perch = c.rider
    c.mode = 'free'
    c.applyPose()
    if (perch) {
      c.mode = 'perched'
      this.ride()
    } else c.applyRates()
    c.applyPose()
  }

  private lieDown(): void {
    const { c } = this
    const cur = c.pos.winPos()
    if (!cur) return
    if (c.mode === 'perched' && c.rider) {
      // lie along the window edge: the feet line sits on the edge where the seat was
      const seat = { x: cur.x + c.pos.geo().seat.x, y: cur.y + c.pos.geo().seat.y }
      c.pos.stopFollow()
      c.pos.place(c.pos.fromFeet(seat))
    }
    c.mode = 'napping'
    this.since = Date.now()
    c.applyPose()
  }
}
