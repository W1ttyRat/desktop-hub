// Phase 30: the glitch jump that moves the pet window while it is invisible.
import { IPC } from '@shared/ipc'
import { timingFor } from '@shared/mascot/zap'
import type { PetState, Pt } from './state'

export interface ZapJump {
  /** Glitch-jump the window to `target` (top-left); `done` runs once it is visible again. */
  to(target: Pt, done?: () => void): boolean
  stop(): void
  active(): boolean
}

export function createZapJump(s: PetState): ZapJump {
  let timers: ReturnType<typeof setTimeout>[] = []
  let zapping = false
  const stop = (): void => {
    if (!zapping) return
    timers.forEach(clearTimeout)
    timers = []
    zapping = false
    s.toPet(IPC.petZap, { phase: 'end', ms: 0, calm: s.move.calm })
  }
  const to = (target: Pt, done?: () => void): boolean => {
    if (!s.win || s.win.isDestroyed() || zapping || s.drag) return false
    const t = timingFor(s.move.calm)
    const outMs = t.out * 1000
    const inMs = t.in * 1000
    const gapMs = (t.gapMin + Math.random() * (t.gapMax - t.gapMin)) * 1000
    zapping = true
    s.win.setIgnoreMouseEvents(true, { forward: true }) // nothing clickable while it flickers
    s.toPet(IPC.petZap, { phase: 'out', ms: outMs, calm: s.move.calm })
    timers.push(
      setTimeout(() => {
        if (!s.win || s.win.isDestroyed() || s.drag) return stop()
        s.place(target)
        s.toPet(IPC.petZap, { phase: 'in', ms: inMs, calm: s.move.calm })
      }, outMs + gapMs),
      setTimeout(() => {
        stop()
        done?.()
      }, outMs + gapMs + inMs)
    )
    return true
  }
  return { to, stop, active: () => zapping }
}
