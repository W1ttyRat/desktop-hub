// Phase 27: a short stroll along the desktop edge, walked or zapped depending on the movement style.
import { IPC } from '@shared/ipc'
import { clampToArea } from '@shared/mascot/zap'
import { clampPetPosition, strollTarget } from '../petPosition'
import { homeAreas, primaryArea } from './screenSpot'
import type { PetState, Pt } from './state'
import type { ZapJump } from './zapJump'

/** The pet height the stroll distances and speed were tuned for. */
const STRIDE_BASE = 280

export interface Stroll {
  /** Does nothing while the pet may not move on its own or the companion is `busy`. */
  start(busy: boolean): void
  /** Also ends a zap jump. */
  stop(): void
  walking(): boolean
}

export function createStroll(s: PetState, zap: ZapJump): Stroll {
  let walk: ReturnType<typeof setInterval> | null = null
  const nextStroll = (x: number, y: number): Pt =>
    strollTarget({ x, y }, s.size, homeAreas(s), primaryArea(), Math.random(), Math.random(), s.size / STRIDE_BASE)
  const startZap = (): void => {
    if (!s.win || s.win.isDestroyed()) return
    const [x, y] = s.win.getPosition()
    // Fully inside the work area the window sits on (clampPetPosition only needs half of it visible, which cut her in half)
    const list = homeAreas(s)
    const ok = clampPetPosition(nextStroll(x, y), s.size, list, primaryArea())
    const area = list.find((a) => ok.x >= a.x && ok.x <= a.x + a.width && ok.y >= a.y && ok.y <= a.y + a.height) ?? list[0] ?? primaryArea()
    zap.to(clampToArea(ok, s.size, area))
  }
  const stop = (): void => {
    zap.stop()
    if (!walk) return
    clearInterval(walk)
    walk = null
    s.toPet(IPC.petWalking, { moving: false, dir: 1 })
  }
  const start = (busy: boolean): void => {
    const win = s.win
    if (!win || win.isDestroyed() || !win.isVisible() || s.drag || walk || zap.active()) return
    if (!s.roam || !s.options.stroll || s.options.locked || s.testing || busy) return
    if (s.move.style === 'zap') return startZap()
    const [x, y] = win.getPosition()
    const target = nextStroll(x, y)
    const dir: 1 | -1 = target.x >= x ? 1 : -1
    const STEP = Math.max(1, Math.round((2 * s.size) / STRIDE_BASE))
    s.toPet(IPC.petWalking, { moving: true, dir })
    walk = setInterval(() => {
      if (!s.win || s.win.isDestroyed() || !s.win.isVisible() || s.drag) return stop()
      const [cx, cy] = s.win.getPosition()
      const left = target.x - cx
      if (Math.abs(left) <= STEP) {
        s.place({ x: target.x, y: cy })
        return stop()
      }
      s.place({ x: cx + Math.sign(left) * STEP, y: cy })
    }, 33)
  }
  return { start, stop, walking: () => walk !== null }
}
